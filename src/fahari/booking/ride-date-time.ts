import { BadRequestException } from '@nestjs/common';
import { differenceInCalendarDays } from 'date-fns';

export const DEFAULT_RIDE_TIMEZONE = 'Africa/Lagos';

const RIDE_DATE_TIME_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:?\d{2})?$/;

type CivilDateTime = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  millisecond: number;
};

export function isRideDateTime(value: unknown): value is string {
  return typeof value === 'string' && RIDE_DATE_TIME_PATTERN.test(value);
}

export function rideDateTimeToUtc(
  rideDateTime: string,
  timeZone: string,
): Date {
  const parsedRideDateTime = parseRideDateTime(rideDateTime);
  if (parsedRideDateTime.offset) {
    const utcInstant = new Date(rideDateTime);
    if (Number.isNaN(utcInstant.getTime())) {
      throw new BadRequestException('ride date-time must be a valid date-time');
    }
    return utcInstant;
  }

  return zonedCivilDateTimeToUtc(parsedRideDateTime.civilDateTime, timeZone);
}

export function differenceInCalendarDaysInTimeZone(
  laterDateTime: Date,
  earlierDateTime: Date,
  timeZone: string,
): number {
  return differenceInCalendarDays(
    calendarDateInTimeZone(laterDateTime, timeZone),
    calendarDateInTimeZone(earlierDateTime, timeZone),
  );
}

function parseRideDateTime(rideDateTime: string): {
  civilDateTime: CivilDateTime;
  offset?: string;
} {
  const matchedRideDateTime = RIDE_DATE_TIME_PATTERN.exec(rideDateTime);
  if (!matchedRideDateTime) {
    throw new BadRequestException(
      'ride date-time must be an ISO date-time, with or without a UTC offset',
    );
  }

  const [
    ,
    year,
    month,
    day,
    hour,
    minute,
    second = '0',
    fraction = '0',
    offset,
  ] = matchedRideDateTime;

  return {
    civilDateTime: {
      year: Number(year),
      month: Number(month),
      day: Number(day),
      hour: Number(hour),
      minute: Number(minute),
      second: Number(second),
      millisecond: Number(fraction.padEnd(3, '0')),
    },
    offset,
  };
}

function zonedCivilDateTimeToUtc(
  civilDateTime: CivilDateTime,
  timeZone: string,
): Date {
  const civilAsUtcMs = Date.UTC(
    civilDateTime.year,
    civilDateTime.month - 1,
    civilDateTime.day,
    civilDateTime.hour,
    civilDateTime.minute,
    civilDateTime.second,
    civilDateTime.millisecond,
  );

  let utcInstant = new Date(civilAsUtcMs);
  utcInstant = new Date(civilAsUtcMs - timeZoneOffsetMs(utcInstant, timeZone));
  utcInstant = new Date(civilAsUtcMs - timeZoneOffsetMs(utcInstant, timeZone));

  const convertedCivilDateTime = civilDateTimeInTimeZone(utcInstant, timeZone);
  if (!sameCivilDateTime(convertedCivilDateTime, civilDateTime)) {
    throw new BadRequestException(
      'ride date-time does not exist in the sent timezone',
    );
  }

  return utcInstant;
}

function calendarDateInTimeZone(instant: Date, timeZone: string): Date {
  const civilDateTime = civilDateTimeInTimeZone(instant, timeZone);
  return new Date(
    Date.UTC(civilDateTime.year, civilDateTime.month - 1, civilDateTime.day),
  );
}

function timeZoneOffsetMs(instant: Date, timeZone: string): number {
  const civilDateTime = civilDateTimeInTimeZone(instant, timeZone);
  const civilAsUtcMs = Date.UTC(
    civilDateTime.year,
    civilDateTime.month - 1,
    civilDateTime.day,
    civilDateTime.hour,
    civilDateTime.minute,
    civilDateTime.second,
    instant.getUTCMilliseconds(),
  );
  return civilAsUtcMs - instant.getTime();
}

function civilDateTimeInTimeZone(
  instant: Date,
  timeZone: string,
): CivilDateTime {
  const formattedParts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);

  return {
    year: partValue(formattedParts, 'year'),
    month: partValue(formattedParts, 'month'),
    day: partValue(formattedParts, 'day'),
    hour: partValue(formattedParts, 'hour') % 24,
    minute: partValue(formattedParts, 'minute'),
    second: partValue(formattedParts, 'second'),
    millisecond: instant.getUTCMilliseconds(),
  };
}

function partValue(
  formattedParts: Intl.DateTimeFormatPart[],
  partType: Intl.DateTimeFormatPartTypes,
): number {
  const matchedPart = formattedParts.find(
    (formattedPart) => formattedPart.type === partType,
  );
  if (!matchedPart) {
    throw new Error(`missing ${partType} in timezone conversion`);
  }
  return Number(matchedPart.value);
}

function sameCivilDateTime(left: CivilDateTime, right: CivilDateTime): boolean {
  return (
    left.year === right.year &&
    left.month === right.month &&
    left.day === right.day &&
    left.hour === right.hour &&
    left.minute === right.minute &&
    left.second === right.second &&
    left.millisecond === right.millisecond
  );
}
