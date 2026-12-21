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
import {
  formatPassengerSummary,
  formatRideRequestFare,
} from '@/emails/templates/fahari/ride-request-email-format';
import { fahariTailwindConfig } from '@/emails/templates/fahari/theme';

export interface RideRequestGuestTemplateProps {
  requestId: number;
  guestFirstName: string;
  experienceName: string;
  pickupTime: string;
  pickupDate: string;
  pickupLocalNote: string | null;
  pickupPlace: string;
  leavingTime: string | null;
  leavingDate: string | null;
  leavingLocalNote: string | null;
  numberOfPassengers: number;
  amount: string;
  currency: string;
  helpEmail: string;
}

export const RideRequestGuestTemplate = ({
  requestId,
  guestFirstName,
  experienceName,
  pickupTime,
  pickupDate,
  pickupLocalNote,
  pickupPlace,
  leavingTime,
  leavingDate,
  leavingLocalNote,
  numberOfPassengers,
  amount,
  currency,
  helpEmail,
}: RideRequestGuestTemplateProps): React.ReactElement => {
  const hasReturnJourney = Boolean(leavingTime && leavingDate);
  const formattedFare = formatRideRequestFare(amount, currency);
  const guestIntro = hasReturnJourney
    ? 'We have the times, the pickup, and the return. The team will confirm the car and write again before you travel.'
    : 'We have the time and the pickup. The team will confirm the car and write again before you travel.';

  return (
    <Html>
      <Head>
        <FahariFonts />
      </Head>
      <Tailwind config={fahariTailwindConfig}>
        <Body className="bg-[#f4f1ea] font-inter">
          <Preview>{`${guestFirstName}, your car to ${experienceName} is requested.`}</Preview>
          <Container className="mx-auto my-0 max-w-[600px] bg-[#f4f1ea] px-[28px] py-[28px]">
            <Container className="rounded-[4px] bg-white">
              <Section className="bg-white px-[32px] pt-[24px]">
                <Img
                  src={FAHARI_FULL_LOGO_SRC}
                  width="126"
                  height="76"
                  alt="Fahari"
                  className="block"
                />
              </Section>

              <Section className="bg-[#012420] px-[32px] pt-[20px] pb-[32px]">
                <Text className="m-0 text-[11px] leading-[15px] font-semibold text-[#89c9ca]">
                  REQUEST #{requestId}
                </Text>
                <Heading className="mt-[16px] mb-0 p-0 text-[28px] leading-[39px] font-semibold text-[#f7f4ee]">
                  {guestFirstName}, your car to {experienceName} is requested.
                </Heading>
                <Text className="mt-[16px] mb-0 text-[14px] leading-[20px] text-[#d5ddd8]">
                  {guestIntro}
                </Text>
              </Section>

              <Section className="px-[32px] py-[32px]">
                <Text className="m-0 text-[11px] leading-[15px] font-semibold text-[#2f6a58]">
                  GOING
                </Text>
                <Text className="mt-[4px] mb-0 text-[32px] leading-[43px] font-semibold text-[#012420]">
                  {pickupTime}
                </Text>
                <Text className="mt-[4px] mb-0 text-[14px] leading-[19px] font-medium text-[#012420]">
                  {pickupDate}
                </Text>
                {pickupLocalNote && (
                  <Text className="mt-[4px] mb-0 text-[13px] leading-[18px] text-[#62748e]">
                    {pickupLocalNote}
                  </Text>
                )}
                <Text className="mt-[4px] mb-0 text-[13px] leading-[18px] text-[#45556c]">
                  {pickupPlace}
                </Text>

                <Section className="mt-[22px]">
                  <Row>
                    <Column className="w-[18px]">
                      <Section className="h-[8px] w-[8px] rounded-[4px] bg-[#89c9ca]" />
                    </Column>
                    <Column>
                      <Text className="m-0 text-[14px] leading-[19px] font-semibold text-[#012420]">
                        {experienceName}
                      </Text>
                    </Column>
                  </Row>
                </Section>

                {hasReturnJourney && leavingTime && leavingDate && (
                  <Section className="mt-[22px]">
                    <Text className="m-0 text-[11px] leading-[15px] font-semibold text-[#2f6a58]">
                      LEAVING
                    </Text>
                    <Text className="mt-[4px] mb-0 text-[32px] leading-[43px] font-semibold text-[#012420]">
                      {leavingTime}
                    </Text>
                    <Text className="mt-[4px] mb-0 text-[14px] leading-[19px] font-medium text-[#012420]">
                      {leavingDate}
                    </Text>
                    {leavingLocalNote && (
                      <Text className="mt-[4px] mb-0 text-[13px] leading-[18px] text-[#62748e]">
                        {leavingLocalNote}
                      </Text>
                    )}
                  </Section>
                )}

                <Section className="mt-[22px] h-[1px] bg-[#e5e5e5]" />

                <Section className="mt-[22px]">
                  <Text className="m-0 text-[16px] leading-[22px] font-semibold text-[#012420]">
                    What happens next
                  </Text>
                  <Text className="mt-[10px] mb-0 text-[14px] leading-[20px] text-[#012420]">
                    1 We confirm the car for these times.
                  </Text>
                  <Text className="mt-[10px] mb-0 text-[14px] leading-[20px] text-[#012420]">
                    2 Your driver meets you at the pickup.
                  </Text>
                  {hasReturnJourney && (
                    <Text className="mt-[10px] mb-0 text-[14px] leading-[20px] text-[#012420]">
                      3 After {experienceName}, the car returns you to the same
                      place.
                    </Text>
                  )}
                </Section>

                <Section className="mt-[22px]">
                  <Row>
                    <Column>
                      <Text className="m-0 text-[13px] leading-[18px] text-[#62748e]">
                        {formatPassengerSummary(
                          numberOfPassengers,
                          hasReturnJourney,
                        )}
                      </Text>
                    </Column>
                    <Column align="right">
                      <Text className="m-0 text-[20px] leading-[27px] font-semibold text-[#012420]">
                        {formattedFare}
                      </Text>
                    </Column>
                  </Row>
                </Section>

                <Text className="mt-[22px] mb-0 text-[13px] leading-[18px] text-[#45556c]">
                  If a time needs to change, write to {helpEmail} and quote
                  request #{requestId}.
                </Text>
              </Section>
            </Container>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
};

RideRequestGuestTemplate.PreviewProps = {
  requestId: 6,
  guestFirstName: 'Alade',
  experienceName: 'Ara Iye',
  pickupTime: '16:00 WAT',
  pickupDate: 'Tuesday 17 November 2026',
  pickupLocalNote: '15:00 in London, the time zone you booked from.',
  pickupPlace: '12 Admiralty Way, Lekki · Opposite Shoprite',
  leavingTime: '11:00 WAT',
  leavingDate: 'Wednesday 18 November 2026',
  leavingLocalNote:
    '10:00 in London. The same car brings you back to your pickup.',
  numberOfPassengers: 1,
  amount: '88245.00',
  currency: 'NGN',
  helpEmail: 'humans@fahari.io',
} satisfies RideRequestGuestTemplateProps;

export default RideRequestGuestTemplate;
