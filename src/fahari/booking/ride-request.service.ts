import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { RideRequestState, TripType } from '@/generated/prisma/enums';
import { getClientDetailsOrThrow } from '@/fahari/booking/ride-booking/query';
import ChauffeurFare from '@/fahari/booking/calculator/chauffeur-pricer';
import { CreateRideRequestDto } from '@/fahari/booking/dto/create-ride-request.dto';
import {
  RideRequestResponseDto,
  toRideRequestResponse,
} from '@/fahari/booking/dto/ride-request-response.dto';
import {
  DEFAULT_RIDE_TIMEZONE,
  rideDateTimeToUtc,
} from '@/fahari/booking/ride-date-time';
import Queue from '@/scheduler/queue';
import TaskQueue from '@/scheduler/tasks';
import RideRequestParams from '@/scheduler/params/ride-request.params';

@Injectable()
export class RideRequestService {
  logger = new Logger(RideRequestService.name);

  constructor(
    private readonly prismaService: PrismaService,
    private readonly chauffeurFare: ChauffeurFare,
    private readonly queue: Queue,
  ) {}

  async create(
    createRideRequestDto: CreateRideRequestDto,
  ): Promise<RideRequestResponseDto> {
    const timezone = createRideRequestDto.timezone ?? DEFAULT_RIDE_TIMEZONE;
    const pickupDateTime = rideDateTimeToUtc(
      createRideRequestDto.pickupDateTime,
      timezone,
    );
    const departureDateTime = createRideRequestDto.departureDateTime
      ? rideDateTimeToUtc(createRideRequestDto.departureDateTime, timezone)
      : undefined;
    if (
      departureDateTime &&
      departureDateTime.getTime() <= pickupDateTime.getTime()
    ) {
      throw new BadRequestException('departure must be after pickup');
    }
    const tripType = departureDateTime ? TripType.ROUND_TRIP : TripType.ONE_WAY;

    const client = getClientDetailsOrThrow(createRideRequestDto.experienceCode);
    const vehicle = client.vehicles.at(0);
    if (
      !vehicle ||
      createRideRequestDto.numberOfPassengers > vehicle.maximumPassengers
    ) {
      throw new BadRequestException('cannot find vehicle with capacity');
    }

    const quotedAmount = this.chauffeurFare.amount(
      client,
      pickupDateTime,
      departureDateTime,
      timezone,
    );
    const rideRequest = await this.prismaService.rideRequest.create({
      data: {
        experienceCode: client.code,
        numberOfPassengers: createRideRequestDto.numberOfPassengers,
        pickupLocation: createRideRequestDto.pickupLocation,
        nearestLandmark: createRideRequestDto.nearestLandmark,
        pickupDateTime,
        departureDateTime: departureDateTime ?? null,
        tripType,
        firstName: createRideRequestDto.firstName,
        lastName: createRideRequestDto.lastName,
        email: createRideRequestDto.email,
        countryCallingCode: createRideRequestDto.phoneNumber.countryCallingCode,
        nationalNumber: createRideRequestDto.phoneNumber.nationalNumber,
        currency: 'NGN',
        minorAmount: quotedAmount,
        timezone,
        state: RideRequestState.PENDING,
      },
    });

    this.logger.log(`created ride request id=${rideRequest.id}`);
    await this.queue.add(
      TaskQueue.NEW_RIDE_REQUEST,
      RideRequestParams.of(rideRequest.id, client.code),
    );
    return toRideRequestResponse(rideRequest);
  }
}
