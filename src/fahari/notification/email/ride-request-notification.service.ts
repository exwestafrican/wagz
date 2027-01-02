import { Inject, Injectable, Logger } from '@nestjs/common';
import { render } from '@react-email/render';
import React from 'react';
import { EMAIL_CLIENT, type EmailClient } from '@/messaging/email/email-client';
import { RideRequestGuestTemplate } from '@/emails/templates/fahari/ride-request-guest-template';
import { RideRequestReceivedTemplate } from '@/emails/templates/fahari/ride-request-received-template';
import { BOOKINGS_EMAIL } from '@/fahari/const';
import type { ChauffeurClient } from '@/fahari/booking/ride-booking/ride-booking.config';
import { formatMinorAmount } from '@/fahari/booking/money';
import type { RideRequest } from '@/generated/prisma/client';

@Injectable()
export class RideRequestNotificationService {
  private readonly logger = new Logger(RideRequestNotificationService.name);

  constructor(
    @Inject(EMAIL_CLIENT) private readonly emailClient: EmailClient,
  ) {}

  async notify(
    rideRequest: RideRequest,
    client: ChauffeurClient,
  ): Promise<void> {
    await this.sendAdminRideRequestEmail(rideRequest, client);
    await this.sendGuestRideRequestEmail(rideRequest, client);
  }

  private async sendAdminRideRequestEmail(
    rideRequest: RideRequest,
    client: ChauffeurClient,
  ): Promise<void> {
    const emailHtml = await render(
      React.createElement(RideRequestReceivedTemplate, {
        requestId: rideRequest.id,
        experienceName: client.name,
        guestName: `${rideRequest.firstName} ${rideRequest.lastName}`,
        guestEmail: rideRequest.email,
        guestPhone: `${rideRequest.countryCallingCode} ${rideRequest.nationalNumber}`,
        pickupLocation: rideRequest.pickupLocation,
        nearestLandmark: rideRequest.nearestLandmark,
        pickupDateTime: formatRideDateTime(rideRequest.pickupDateTime),
        departureDateTime:
          rideRequest.departureDateTime &&
          formatRideDateTime(rideRequest.departureDateTime),
        numberOfPassengers: rideRequest.numberOfPassengers,
        amount: formatMinorAmount(rideRequest.minorAmount),
        currency: rideRequest.currency,
      }),
    );

    await this.emailClient.send({
      from: { email: BOOKINGS_EMAIL, name: 'Fahari Bookings' },
      to: {
        email: client.notificationEmail,
        name: client.name,
      },
      subject: `New ride request: ${client.name}`,
      html: emailHtml,
    });

    this.logger.log(
      `Ride request email sent for ride request id=${rideRequest.id}`,
    );
  }

  private async sendGuestRideRequestEmail(
    rideRequest: RideRequest,
    client: ChauffeurClient,
  ): Promise<void> {
    const emailHtml = await render(
      React.createElement(RideRequestGuestTemplate, {
        requestId: rideRequest.id,
        guestFirstName: rideRequest.firstName,
        experienceName: client.name,
        pickupTime: formatGuestRideTime(rideRequest.pickupDateTime),
        pickupDate: formatGuestRideDate(rideRequest.pickupDateTime),
        pickupLocalNote: null,
        pickupPlace: formatGuestPickupPlace(rideRequest),
        leavingTime:
          rideRequest.departureDateTime &&
          formatGuestRideTime(rideRequest.departureDateTime),
        leavingDate:
          rideRequest.departureDateTime &&
          formatGuestRideDate(rideRequest.departureDateTime),
        leavingLocalNote: null,
        numberOfPassengers: rideRequest.numberOfPassengers,
        amount: formatMinorAmount(rideRequest.minorAmount),
        currency: rideRequest.currency,
        helpEmail: client.notificationEmail,
      }),
    );

    await this.emailClient.send({
      from: { email: BOOKINGS_EMAIL, name: 'Fahari Bookings' },
      to: {
        email: rideRequest.email,
        name: `${rideRequest.firstName} ${rideRequest.lastName}`,
      },
      subject: `${rideRequest.firstName}, your car to ${client.name} is requested.`,
      html: emailHtml,
    });

    this.logger.log(
      `Guest ride request email sent for ride request id=${rideRequest.id}`,
    );
  }
}

function formatRideDateTime(date: Date): string {
  const formatted = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Lagos',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
  return `${formatted} WAT`;
}

function formatGuestRideTime(date: Date): string {
  const formatted = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Lagos',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
  return `${formatted} WAT`;
}

function formatGuestRideDate(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Lagos',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
    .format(date)
    .replace(',', '');
}

function formatGuestPickupPlace(rideRequest: RideRequest): string {
  if (rideRequest.nearestLandmark) {
    return `${rideRequest.pickupLocation} · ${rideRequest.nearestLandmark}`;
  }
  return rideRequest.pickupLocation;
}
