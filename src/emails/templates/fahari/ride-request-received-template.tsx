import {
  Html,
  Head,
  Tailwind,
  Body,
  Container,
  Heading,
  Text,
  Section,
  Row,
  Column,
  Preview,
  Img,
} from '@react-email/components';
import React from 'react';
import { FAHARI_FULL_LOGO_SRC } from '@/emails/fahari-full-logo';
import { FahariFonts } from '@/emails/fonts/fahari';
import { formatRideRequestFare } from '@/emails/templates/fahari/ride-request-email-format';
import { fahariTailwindConfig } from '@/emails/templates/fahari/theme';

export interface RideRequestReceivedTemplateProps {
  requestId: number;
  experienceName: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  pickupLocation: string;
  nearestLandmark: string | null;
  pickupDateTime: string;
  departureDateTime: string | null;
  numberOfPassengers: number;
  amount: string;
  currency: string;
  guestTimezone?: string | null;
  pickupLocalTimeLabel?: string | null;
  pickupLocalTime?: string | null;
  departureLocalTimeLabel?: string | null;
  departureLocalTime?: string | null;
  timezoneNote?: string | null;
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <Row>
      <Column>
        <Text className="m-0 text-[12px] leading-[17px] font-medium text-[#62748e]">
          {label}
        </Text>
      </Column>
      <Column align="right" className="w-[340px]">
        <Text className="m-0 text-right text-[14px] leading-[20px] font-medium text-[#012420]">
          {value}
        </Text>
      </Column>
    </Row>
  );
}

export const RideRequestReceivedTemplate = ({
  requestId,
  experienceName,
  guestName,
  guestEmail,
  guestPhone,
  pickupLocation,
  nearestLandmark,
  pickupDateTime,
  departureDateTime,
  numberOfPassengers,
  amount,
  currency,
  guestTimezone = null,
  pickupLocalTimeLabel = null,
  pickupLocalTime = null,
  departureLocalTimeLabel = null,
  departureLocalTime = null,
  timezoneNote = null,
}: RideRequestReceivedTemplateProps): React.ReactElement => {
  const formattedFare = formatRideRequestFare(amount, currency);
  const tripSummary = departureDateTime
    ? `${guestName} requested a private ride to ${experienceName} and back.`
    : `${guestName} requested a private ride to ${experienceName}.`;

  return (
    <Html>
      <Head>
        <FahariFonts />
      </Head>
      <Tailwind config={fahariTailwindConfig}>
        <Body className="bg-[#f4f1ea] font-inter">
          <Preview>{`New ride request: ${experienceName}`}</Preview>
          <Container className="mx-auto my-0 max-w-[600px] bg-[#f4f1ea] px-[28px] py-[28px]">
            <Container className="rounded-[4px] bg-white px-[32px] py-[32px]">
              <Img
                src={FAHARI_FULL_LOGO_SRC}
                width="126"
                height="76"
                alt="Fahari"
                className="block"
              />

              <Section className="mt-[20px]">
                <Text className="m-0 text-[11px] leading-[15px] font-semibold text-[#2f6a58]">
                  NEW RIDE REQUEST
                </Text>
                <Heading className="mt-[6px] mb-0 p-0 text-[28px] leading-[38px] font-semibold text-[#012420]">
                  Request #{requestId}
                </Heading>
                <Text className="mt-[6px] mb-0 text-[14px] leading-[20px] text-[#45556c]">
                  {tripSummary}
                </Text>
              </Section>

              <Section className="mt-[20px]">
                <Text className="m-0 mb-[12px] text-[11px] leading-[15px] font-semibold text-[#62748e]">
                  GUEST
                </Text>
                <DetailRow label="Name" value={guestName} />
                <Section className="mt-[12px]">
                  <DetailRow label="Email" value={guestEmail} />
                </Section>
                <Section className="mt-[12px]">
                  <DetailRow label="Phone" value={guestPhone} />
                </Section>
                {guestTimezone && (
                  <Section className="mt-[12px]">
                    <DetailRow label="Guest timezone" value={guestTimezone} />
                  </Section>
                )}
              </Section>

              <Section className="mt-[20px] h-[1px] bg-[#e5e5e5]" />

              <Section className="mt-[20px]">
                <Text className="m-0 mb-[12px] text-[11px] leading-[15px] font-semibold text-[#62748e]">
                  TRIP
                </Text>
                <DetailRow label="Pickup" value={pickupLocation} />
                {nearestLandmark && (
                  <Section className="mt-[12px]">
                    <DetailRow
                      label="Nearest landmark"
                      value={nearestLandmark}
                    />
                  </Section>
                )}
                <Section className="mt-[12px]">
                  <DetailRow label="Pickup time" value={pickupDateTime} />
                </Section>
                {pickupLocalTimeLabel && pickupLocalTime && (
                  <Section className="mt-[12px]">
                    <DetailRow
                      label={pickupLocalTimeLabel}
                      value={pickupLocalTime}
                    />
                  </Section>
                )}
                {departureDateTime && (
                  <Section className="mt-[12px]">
                    <DetailRow
                      label="Departure time"
                      value={departureDateTime}
                    />
                  </Section>
                )}
                {departureDateTime &&
                  departureLocalTimeLabel &&
                  departureLocalTime && (
                    <Section className="mt-[12px]">
                      <DetailRow
                        label={departureLocalTimeLabel}
                        value={departureLocalTime}
                      />
                    </Section>
                  )}
                <Section className="mt-[12px]">
                  <DetailRow
                    label="Passengers"
                    value={String(numberOfPassengers)}
                  />
                </Section>
              </Section>

              <Section className="mt-[20px] h-[1px] bg-[#e5e5e5]" />

              <Section className="mt-[20px]">
                <Row>
                  <Column>
                    <Text className="m-0 text-[14px] leading-[19px] font-semibold text-[#012420]">
                      Total
                    </Text>
                  </Column>
                  <Column align="right">
                    <Text className="m-0 text-[22px] leading-[30px] font-semibold text-[#012420]">
                      {formattedFare}
                    </Text>
                  </Column>
                </Row>
              </Section>

              {timezoneNote && (
                <Text className="mt-[20px] mb-0 text-[12px] leading-[17px] text-[#62748e]">
                  {timezoneNote}
                </Text>
              )}
            </Container>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
};

RideRequestReceivedTemplate.PreviewProps = {
  requestId: 6,
  experienceName: 'Ara Iye',
  guestName: 'Alade Tumise',
  guestEmail: 'alade.tumise@example.com',
  guestPhone: '+234 803 123 4567',
  pickupLocation: '12 Admiralty Way, Lekki',
  nearestLandmark: 'Opposite Shoprite',
  pickupDateTime: '17 Nov 2026, 16:00 WAT',
  departureDateTime: '18 Nov 2026, 11:00 WAT',
  numberOfPassengers: 1,
  amount: '88245.00',
  currency: 'NGN',
  guestTimezone: 'Europe/London · GMT',
  pickupLocalTimeLabel: 'London time',
  pickupLocalTime: '15:00 GMT',
  departureLocalTimeLabel: 'London time',
  departureLocalTime: '10:00 GMT',
  timezoneNote:
    'Pickup and departure are in West Africa Time. The guest booked from Europe/London.',
} satisfies RideRequestReceivedTemplateProps;

export default RideRequestReceivedTemplate;
