import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import {
  BadRequestException,
  INestApplication,
  NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { PrismaModule } from '@/prisma/prisma.module';
import { PrismaService } from '@/prisma/prisma.service';
import { createTestApp } from '@/test-helpers/test-app';
import { resetDb } from '@/test-helpers/rest-db';
import {
  QueuedJobStatus,
  RideRequestState,
  TripType,
} from '@/generated/prisma/enums';
import { BookingController } from '@/fahari/booking/booking.controller';
import { RideRequestService } from '@/fahari/booking/ride-request.service';
import { ResortLineItemPricer } from '@/fahari/booking/calculator/resort-line-item-pricer';
import ChauffeurFare from '@/fahari/booking/calculator/chauffeur-pricer';
import { CreateRideRequestDto } from '@/fahari/booking/dto/create-ride-request.dto';
import { CalculateRideFareQueryDto } from '@/fahari/booking/dto/calculate-ride-fare-query.dto';
import Queue from '@/scheduler/queue';
import TaskQueue from '@/scheduler/tasks';
import { UnavailablePlacesClient } from '@/fahari/booking/places/unavailable-places.client';

function araIyeRoundTrip(
  overrides: Partial<CreateRideRequestDto> = {},
): CreateRideRequestDto {
  return plainToInstance(CreateRideRequestDto, {
    experienceCode: 'araiye',
    numberOfPassengers: 1,
    pickupLocation: '12 Admiralty Way, Lekki',
    nearestLandmark: 'Opposite Shoprite',
    pickupDateTime: '2026-10-21T14:00:00.000Z',
    departureDateTime: '2026-10-22T10:00:00.000Z',
    firstName: 'Amara',
    lastName: 'Okafor',
    email: 'guest@example.com',
    phoneNumber: {
      countryCallingCode: '+234',
      nationalNumber: '8031234567',
    },
    timezone: 'Africa/Lagos',
    ...overrides,
  });
}

describe('BookingController', () => {
  let app: INestApplication;
  let prismaService: PrismaService;
  let bookingController: BookingController;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [ConfigModule.forRoot(), PrismaModule],
      providers: [],
    }).compile();

    app = await createTestApp(module);
    prismaService = app.get(PrismaService);
    const chauffeurFare = new ChauffeurFare();
    bookingController = new BookingController(
      new ResortLineItemPricer(),
      new RideRequestService(
        prismaService,
        chauffeurFare,
        new Queue(prismaService),
      ),
      chauffeurFare,
      new UnavailablePlacesClient(),
    );
  });

  afterEach(async () => {
    await resetDb(prismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('getListing', () => {
    it('returns prices in naira', () => {
      expect(bookingController.getListing({ code: 'araiye' })).toMatchObject({
        pricePerNight: '150000.00',
        currency: 'NGN',
        billing: {
          accommodation: {
            basePrice: '150000.00',
            additionalNightPrice: '50000.00',
          },
        },
        rideProviders: [
          {
            sameDayReturnPrice: '69660.00',
            multipleDaysReturnPrice: '88245.00',
          },
        ],
      });
    });
  });

  describe('listChauffeurClients', () => {
    it('returns the chauffeur clients', () => {
      expect(bookingController.listChauffeurClients()).toEqual([
        expect.objectContaining({ code: 'araiye', name: 'ara iye' }),
        expect.objectContaining({
          code: 'softdays',
          name: 'soft days by Ade x Ede',
        }),
      ]);
    });
  });

  describe('getChauffeurClient', () => {
    it('returns the ara iye client', () => {
      expect(
        bookingController.getChauffeurClient({ code: 'araiye' }),
      ).toMatchObject({
        code: 'araiye',
        name: 'ara iye',
        fareNote:
          'Your car includes pickup to the resort and the return ride. The total covers both journeys',
      });
    });

    it('throws NotFoundException when the client does not exist', () => {
      expect(() =>
        bookingController.getChauffeurClient({ code: 'missing-client' }),
      ).toThrow(NotFoundException);
    });
  });

  describe('calculateBilling', () => {
    it('returns the quote in naira', () => {
      expect(
        bookingController.calculateBilling({
          resortCode: 'araiye',
          numberOfNights: 2,
          lineItem: 'ride',
          numberOfGuests: 3,
        }),
      ).toEqual({ amount: '88245.00' });
    });
  });

  describe('calculateRideFare', () => {
    it('returns the same-day fare when there is no return', () => {
      expect(
        bookingController.calculateRideFare({
          clientCode: 'araiye',
          pickupDateTime: '2026-10-21T14:00:00.000Z',
          timezone: 'Africa/Lagos',
        }),
      ).toEqual({ amount: '69660.00' });
    });

    it('returns the same-day fare when the return is on the pickup day', () => {
      expect(
        bookingController.calculateRideFare({
          clientCode: 'araiye',
          pickupDateTime: '2026-10-21T14:00:00.000Z',
          returnDateTime: '2026-10-21T22:00:00.000Z',
          timezone: 'Africa/Lagos',
        }),
      ).toEqual({ amount: '69660.00' });
    });

    it('returns the multi-day fare when the return is on a later day', () => {
      expect(
        bookingController.calculateRideFare({
          clientCode: 'araiye',
          pickupDateTime: '2026-10-21T14:00:00.000Z',
          returnDateTime: '2026-10-22T10:00:00.000Z',
          timezone: 'Africa/Lagos',
        }),
      ).toEqual({ amount: '88245.00' });
    });

    it('throws NotFoundException when the client does not exist', () => {
      expect(() =>
        bookingController.calculateRideFare({
          clientCode: 'missing-client',
          pickupDateTime: '2026-02-15T17:30:00.000Z',
          returnDateTime: '2026-02-16T17:30:00.000Z',
          timezone: 'Africa/Lagos',
        }),
      ).toThrow(NotFoundException);
    });

    it('returns one-day pricing for pickup at 00:00 WAT and departure later the same Lagos day', () => {
      expect(
        bookingController.calculateRideFare({
          clientCode: 'araiye',
          pickupDateTime: '2026-12-26T00:00:00',
          returnDateTime: '2026-12-26T14:00:00',
          timezone: 'Africa/Lagos',
        }),
      ).toEqual({ amount: '69660.00' });
    });

    it('rejects a fare lookup when timezone is omitted', async () => {
      const araIyeFareQuery = plainToInstance(CalculateRideFareQueryDto, {
        clientCode: 'araiye',
        pickupDateTime: '2026-10-21T14:00:00.000Z',
        returnDateTime: '2026-10-21T22:00:00.000Z',
      });

      const errors = await validate(araIyeFareQuery);

      expect(errors.map((error) => error.property)).toContain('timezone');
    });
  });

  describe('createRideRequest', () => {
    it('stores a pending ride request in kobo and returns the quote in naira', async () => {
      const rideRequest =
        await bookingController.createRideRequest(araIyeRoundTrip());

      expect(rideRequest).toMatchObject({
        state: RideRequestState.PENDING,
        amount: '88245.00',
        currency: 'NGN',
        experienceCode: 'araiye',
        numberOfPassengers: 1,
        timezone: 'Africa/Lagos',
      });
      expect(rideRequest).not.toHaveProperty('minorAmount');
      expect(rideRequest).not.toHaveProperty('email');
      expect(rideRequest).not.toHaveProperty('phoneNumber');
      expect(rideRequest).not.toHaveProperty('tripType');

      expect(
        await prismaService.rideRequest.findFirst({
          where: { id: rideRequest.id },
        }),
      ).toMatchObject({
        minorAmount: 8_824_500,
        state: RideRequestState.PENDING,
        nearestLandmark: 'Opposite Shoprite',
        countryCallingCode: '+234',
        nationalNumber: '8031234567',
        tripType: TripType.ROUND_TRIP,
        timezone: 'Africa/Lagos',
      });
      expect(await prismaService.booking.count()).toBe(0);

      const queuedRideRequestJob = await prismaService.queuedJob.findFirst({
        where: { taskName: TaskQueue.NEW_RIDE_REQUEST },
      });
      expect(queuedRideRequestJob).toMatchObject({
        taskName: TaskQueue.NEW_RIDE_REQUEST,
        status: QueuedJobStatus.PENDING,
        params: {
          rideRequestId: rideRequest.id,
          experienceCode: 'araiye',
        },
      });
    });

    it('stores a one-way ride request when departure is omitted', async () => {
      const oneWayRideRequest = araIyeRoundTrip();
      delete oneWayRideRequest.departureDateTime;

      const rideRequest =
        await bookingController.createRideRequest(oneWayRideRequest);

      expect(rideRequest).toMatchObject({
        amount: '69660.00',
        departureDateTime: null,
      });
      expect(rideRequest).not.toHaveProperty('tripType');
      expect(
        await prismaService.rideRequest.findFirst({
          where: { id: rideRequest.id },
        }),
      ).toMatchObject({
        minorAmount: 6_966_000,
        tripType: TripType.ONE_WAY,
        departureDateTime: null,
      });
    });

    it('stores the sent timezone on the ride request', async () => {
      const rideRequest = await bookingController.createRideRequest(
        araIyeRoundTrip({ timezone: 'Africa/Lagos' }),
      );

      expect(rideRequest).toMatchObject({ timezone: 'Africa/Lagos' });
      expect(
        await prismaService.rideRequest.findFirst({
          where: { id: rideRequest.id },
        }),
      ).toMatchObject({ timezone: 'Africa/Lagos' });
    });

    it('prices pickup at 00:00 WAT and departure later the same Lagos day as one day', async () => {
      const rideRequest = await bookingController.createRideRequest(
        araIyeRoundTrip({
          pickupDateTime: '2026-12-26T00:00:00',
          departureDateTime: '2026-12-26T14:00:00',
          timezone: 'Africa/Lagos',
        }),
      );

      expect(rideRequest).toMatchObject({
        amount: '69660.00',
        timezone: 'Africa/Lagos',
      });
      expect(
        await prismaService.rideRequest.findFirst({
          where: { id: rideRequest.id },
        }),
      ).toMatchObject({
        pickupDateTime: new Date('2026-12-25T23:00:00.000Z'),
        departureDateTime: new Date('2026-12-26T13:00:00.000Z'),
        timezone: 'Africa/Lagos',
        minorAmount: 6_966_000,
      });
    });

    it('stores picked Lagos times as UTC and keeps UTC instants from existing clients', async () => {
      const pickedLagosRideRequest = await bookingController.createRideRequest(
        araIyeRoundTrip({
          pickupDateTime: '2026-10-21T15:00:00',
          departureDateTime: '2026-10-22T11:00:00',
          timezone: 'Africa/Lagos',
        }),
      );
      const utcRideRequest = await bookingController.createRideRequest(
        araIyeRoundTrip({
          pickupDateTime: '2026-10-21T14:00:00.000Z',
          departureDateTime: '2026-10-22T10:00:00.000Z',
          timezone: 'Africa/Lagos',
        }),
      );

      expect(
        await prismaService.rideRequest.findFirst({
          where: { id: pickedLagosRideRequest.id },
        }),
      ).toMatchObject({
        pickupDateTime: new Date('2026-10-21T14:00:00.000Z'),
        departureDateTime: new Date('2026-10-22T10:00:00.000Z'),
        timezone: 'Africa/Lagos',
      });
      expect(
        await prismaService.rideRequest.findFirst({
          where: { id: utcRideRequest.id },
        }),
      ).toMatchObject({
        pickupDateTime: new Date('2026-10-21T14:00:00.000Z'),
        departureDateTime: new Date('2026-10-22T10:00:00.000Z'),
        timezone: 'Africa/Lagos',
      });
    });

    it('stores and returns the guest timezone when one is sent', async () => {
      const rideRequest = await bookingController.createRideRequest(
        araIyeRoundTrip({ timezone: 'Europe/Dublin' }),
      );

      expect(rideRequest).toMatchObject({ timezone: 'Europe/Dublin' });
      expect(
        await prismaService.rideRequest.findFirst({
          where: { id: rideRequest.id },
        }),
      ).toMatchObject({ timezone: 'Europe/Dublin' });
    });

    it('stores a ride request without a nearest landmark', async () => {
      const rideRequest = await bookingController.createRideRequest(
        araIyeRoundTrip({ nearestLandmark: undefined }),
      );

      expect(
        await prismaService.rideRequest.findFirst({
          where: { id: rideRequest.id },
        }),
      ).toMatchObject({ nearestLandmark: null });
    });

    it('throws NotFoundException when the experience does not exist', async () => {
      await expect(
        bookingController.createRideRequest(
          araIyeRoundTrip({ experienceCode: 'missing-resort' }),
        ),
      ).rejects.toThrow(NotFoundException);

      expect(await prismaService.rideRequest.count()).toBe(0);
      expect(await prismaService.booking.count()).toBe(0);
    });

    it('throws BadRequestException when departure is not after pickup', async () => {
      await expect(
        bookingController.createRideRequest(
          araIyeRoundTrip({
            pickupDateTime: '2026-10-22T10:00:00.000Z',
            departureDateTime: '2026-10-21T14:00:00.000Z',
          }),
        ),
      ).rejects.toThrow(BadRequestException);

      expect(await prismaService.rideRequest.count()).toBe(0);
    });

    it('throws BadRequestException when no vehicle can carry the passengers', async () => {
      await expect(
        bookingController.createRideRequest(
          araIyeRoundTrip({ numberOfPassengers: 4 }),
        ),
      ).rejects.toThrow(BadRequestException);

      expect(await prismaService.rideRequest.count()).toBe(0);
      expect(await prismaService.booking.count()).toBe(0);
    });

    it('rejects an invalid phone number', async () => {
      const rideRequest = araIyeRoundTrip({
        phoneNumber: {
          countryCallingCode: '+234',
          nationalNumber: '816908776',
        },
      });

      const errors = await validate(rideRequest);

      expect(errors.map((error) => error.property)).toContain('phoneNumber');
    });

    it('rejects a ride request when timezone is omitted', async () => {
      const rideRequestWithoutTimezone = {
        ...araIyeRoundTrip(),
        timezone: undefined,
      };

      const errors = await validate(
        plainToInstance(CreateRideRequestDto, rideRequestWithoutTimezone),
      );

      expect(errors.map((error) => error.property)).toContain('timezone');
    });

    it('accepts a picked local date-time without an offset', async () => {
      const rideRequest = araIyeRoundTrip({
        pickupDateTime: '2026-12-26T00:00:00',
        departureDateTime: '2026-12-26T14:00:00',
        timezone: 'Africa/Lagos',
      });

      const errors = await validate(rideRequest);

      expect(errors.map((error) => error.property)).not.toContain(
        'pickupDateTime',
      );
      expect(errors.map((error) => error.property)).not.toContain(
        'departureDateTime',
      );
    });

    it('accepts a valid IANA timezone', async () => {
      const rideRequest = araIyeRoundTrip({ timezone: 'Africa/Lagos' });

      const errors = await validate(rideRequest);

      expect(errors.map((error) => error.property)).not.toContain('timezone');
    });

    it('rejects an invalid timezone', async () => {
      const rideRequest = araIyeRoundTrip({ timezone: 'Invalid/Timezone' });

      const errors = await validate(rideRequest);

      expect(errors.map((error) => error.property)).toContain('timezone');
    });
  });
});
