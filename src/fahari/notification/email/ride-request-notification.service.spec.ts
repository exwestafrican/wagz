import { render } from '@react-email/render';
import { RideRequestGuestTemplate } from '@/emails/templates/fahari/ride-request-guest-template';
import { RideRequestReceivedTemplate } from '@/emails/templates/fahari/ride-request-received-template';
import { getClientDetailsOrThrow } from '@/fahari/booking/ride-booking/query';
import { RideRequestNotificationService } from '@/fahari/notification/email/ride-request-notification.service';
import { RideRequestState, TripType } from '@/generated/prisma/enums';
import type { RideRequest } from '@/generated/prisma/client';
import type { EmailClient } from '@/messaging/email/email-client';
import { BOOKINGS_EMAIL } from '@/fahari/const';

describe('RideRequestNotificationService', () => {
  const araIye = getClientDetailsOrThrow('araiye');
  let emailClient: { send: jest.MockedFunction<EmailClient['send']> };
  let rideRequestNotificationService: RideRequestNotificationService;

  beforeEach(() => {
    emailClient = { send: jest.fn().mockResolvedValue(undefined) };
    rideRequestNotificationService = new RideRequestNotificationService(
      emailClient,
    );
  });

  it('sends the admin and guest emails for a round-trip ride request', async () => {
    const roundTripRideRequest = araIyeRideRequest();

    await rideRequestNotificationService.notify(roundTripRideRequest, araIye);

    expect(emailClient.send).toHaveBeenCalledTimes(2);
    expect(emailClient.send).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        from: { email: BOOKINGS_EMAIL, name: 'Fahari Bookings' },
        to: {
          email: araIye.notificationEmail,
          name: araIye.name,
        },
        subject: `New ride request: ${araIye.name}`,
      }),
    );
    expect(emailClient.send).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        from: { email: BOOKINGS_EMAIL, name: 'Fahari Bookings' },
        to: {
          email: roundTripRideRequest.email,
          name: `${roundTripRideRequest.firstName} ${roundTripRideRequest.lastName}`,
        },
        subject: `${roundTripRideRequest.firstName}, your car to ${araIye.name} is requested.`,
      }),
    );

    expect(renderedTemplateProps(RideRequestReceivedTemplate)).toMatchObject({
      requestId: roundTripRideRequest.id,
      experienceName: araIye.name,
      pickupDateTime: '17 Nov 2026, 16:00 WAT',
      departureDateTime: '18 Nov 2026, 11:00 WAT',
    });
    expect(renderedTemplateProps(RideRequestGuestTemplate)).toEqual({
      requestId: roundTripRideRequest.id,
      guestFirstName: roundTripRideRequest.firstName,
      experienceName: araIye.name,
      pickupTime: '16:00 WAT',
      pickupDate: 'Tuesday 17 November 2026',
      pickupLocalNote: null,
      pickupPlace: '12 Admiralty Way, Lekki · Opposite Shoprite',
      leavingTime: '11:00 WAT',
      leavingDate: 'Wednesday 18 November 2026',
      leavingLocalNote: null,
      numberOfPassengers: roundTripRideRequest.numberOfPassengers,
      amount: '88245.00',
      currency: roundTripRideRequest.currency,
      helpEmail: araIye.notificationEmail,
    });
  });

  it('sends the guest email without a return journey for a one-way ride request', async () => {
    const oneWayRideRequest = araIyeRideRequest({
      departureDateTime: null,
      tripType: TripType.ONE_WAY,
      minorAmount: 6_966_000,
    });

    await rideRequestNotificationService.notify(oneWayRideRequest, araIye);

    expect(emailClient.send).toHaveBeenCalledTimes(2);
    expect(emailClient.send).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        to: {
          email: oneWayRideRequest.email,
          name: `${oneWayRideRequest.firstName} ${oneWayRideRequest.lastName}`,
        },
      }),
    );
    expect(renderedTemplateProps(RideRequestGuestTemplate)).toMatchObject({
      leavingTime: null,
      leavingDate: null,
      leavingLocalNote: null,
      amount: '69660.00',
    });
  });

  it('sends the guest pickup place without a landmark when none was stored', async () => {
    const rideRequestWithoutLandmark = araIyeRideRequest({
      nearestLandmark: null,
    });

    await rideRequestNotificationService.notify(
      rideRequestWithoutLandmark,
      araIye,
    );

    expect(renderedTemplateProps(RideRequestGuestTemplate)).toMatchObject({
      pickupPlace: rideRequestWithoutLandmark.pickupLocation,
      pickupLocalNote: null,
    });
  });
});

function araIyeRideRequest(overrides: Partial<RideRequest> = {}): RideRequest {
  return {
    id: 6,
    experienceCode: 'araiye',
    numberOfPassengers: 1,
    pickupLocation: '12 Admiralty Way, Lekki',
    nearestLandmark: 'Opposite Shoprite',
    pickupDateTime: new Date('2026-11-17T15:00:00.000Z'),
    departureDateTime: new Date('2026-11-18T10:00:00.000Z'),
    firstName: 'Alade',
    tripType: TripType.ROUND_TRIP,
    lastName: 'Tumise',
    email: 'alade.tumise@example.com',
    countryCallingCode: '+234',
    nationalNumber: '8031234567',
    currency: 'NGN',
    minorAmount: 8_824_500,
    timezone: 'Africa/Lagos',
    state: RideRequestState.PENDING,
    createdAt: new Date('2026-11-01T09:00:00.000Z'),
    updatedAt: new Date('2026-11-01T09:00:00.000Z'),
    ...overrides,
  };
}

function renderedTemplateProps(template: unknown): Record<string, unknown> {
  const renderedEmails = jest.mocked(render).mock.calls;
  const matchingEmail = renderedEmails.find(
    ([emailElement]) =>
      isReactElementWithType(emailElement) && emailElement.type === template,
  );
  if (!matchingEmail || !isReactElementWithType(matchingEmail[0])) {
    throw new Error('expected the ride request template to be rendered');
  }
  return matchingEmail[0].props;
}

function isReactElementWithType(
  emailElement: unknown,
): emailElement is { type: unknown; props: Record<string, unknown> } {
  return (
    typeof emailElement === 'object' &&
    emailElement !== null &&
    'type' in emailElement &&
    'props' in emailElement
  );
}
