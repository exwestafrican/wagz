import { BadRequestException } from '@nestjs/common';
import { tz } from '@date-fns/tz';
import { differenceInCalendarDays, isValid, parseISO } from 'date-fns';

export const DEFAULT_RIDE_TIMEZONE = 'Africa/Lagos';

export function isRideDateTime(value: unknown): value is string {
  if (typeof value !== 'string' || !value.includes('T')) {
    return false;
  }

  return isValid(parseISO(value));
}

export function rideDateTimeToUtc(
  rideDateTime: string,
  timeZone: string,
): Date {
  const parsedRideDateTime = parseISO(rideDateTime, { in: tz(timeZone) });
  if (!isValid(parsedRideDateTime)) {
    throw new BadRequestException(
      'ride date-time must be an ISO date-time, with or without a UTC offset',
    );
  }

  return new Date(parsedRideDateTime.getTime());
}

export function differenceInCalendarDaysInTimeZone(
  laterDateTime: Date,
  earlierDateTime: Date,
  timeZone: string,
): number {
  return differenceInCalendarDays(laterDateTime, earlierDateTime, {
    in: tz(timeZone),
  });
}
