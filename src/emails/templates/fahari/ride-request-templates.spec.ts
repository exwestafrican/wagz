jest.mock('@react-email/render', () =>
  jest.requireActual<typeof import('@react-email/render')>(
    '@react-email/render',
  ),
);

import { render } from '@react-email/render';
import React from 'react';
import { RideRequestGuestTemplate } from '@/emails/templates/fahari/ride-request-guest-template';
import { RideRequestReceivedTemplate } from '@/emails/templates/fahari/ride-request-received-template';

describe('ride request email templates', () => {
  it('renders the admin email with the Pen.dev request layout', async () => {
    const adminEmailHtml = await render(
      React.createElement(
        RideRequestReceivedTemplate,
        RideRequestReceivedTemplate.PreviewProps,
      ),
    );

    expect(adminEmailHtml).toContain('NEW RIDE REQUEST');
    expect(adminEmailHtml.replaceAll('<!-- -->', '')).toContain('Request #6');
    expect(adminEmailHtml).toContain(
      'Alade Tumise requested a private ride to Ara Iye and back.',
    );
    expect(adminEmailHtml).toContain('Guest timezone');
    expect(adminEmailHtml).toContain('Europe/London · GMT');
    expect(adminEmailHtml).toContain('London time');
    expect(adminEmailHtml).toContain('₦88,245');
    expect(adminEmailHtml).toContain(
      'Pickup and departure are in West Africa Time. The guest booked from Europe/London.',
    );
  });

  it('omits timezone rows from the admin email when those values are absent', async () => {
    const adminEmailHtml = await render(
      React.createElement(RideRequestReceivedTemplate, {
        requestId: 42,
        experienceName: 'ara iye',
        guestName: 'Amara Okafor',
        guestEmail: 'guest@example.com',
        guestPhone: '+234 8031234567',
        pickupLocation: '12 Admiralty Way, Lekki',
        nearestLandmark: 'Opposite Shoprite',
        pickupDateTime: '21 Oct 2026, 15:00 WAT',
        departureDateTime: '22 Oct 2026, 11:00 WAT',
        numberOfPassengers: 1,
        amount: '88245.00',
        currency: 'NGN',
      }),
    );

    expect(adminEmailHtml.replaceAll('<!-- -->', '')).toContain('Request #42');
    expect(adminEmailHtml).not.toContain('Guest timezone');
    expect(adminEmailHtml).not.toContain('London time');
  });

  it('renders the guest email with the Pen.dev journey layout', async () => {
    const guestEmailHtml = await render(
      React.createElement(
        RideRequestGuestTemplate,
        RideRequestGuestTemplate.PreviewProps,
      ),
    );

    const guestEmailText = guestEmailHtml.replaceAll('<!-- -->', '');
    expect(guestEmailText).toContain('REQUEST #6');
    expect(guestEmailText).toContain(
      'Alade, your car to Ara Iye is requested.',
    );
    expect(guestEmailText).toContain('16:00 WAT');
    expect(guestEmailText).toContain('Tuesday 17 November 2026');
    expect(guestEmailText).toContain(
      '15:00 in London, the time zone you booked from.',
    );
    expect(guestEmailText).toContain('What happens next');
    expect(guestEmailText).toContain('1 passenger · both journeys');
    expect(guestEmailText).toContain(
      'If a time needs to change, write to humans@fahari.io and quote request #6.',
    );
  });
});
