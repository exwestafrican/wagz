type DateParts = { year: number; month: number };

function utcOffsetInMilliseconds(instant: Date, timezone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(instant);
  const part = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value);
  const wallClockAsUtc = Date.UTC(
    part('year'),
    part('month') - 1,
    part('day'),
    part('hour'),
    part('minute'),
    part('second'),
  );
  return wallClockAsUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

function yearAndMonthIn(timezone: string, instant: Date): DateParts {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: 'numeric',
  }).formatToParts(instant);
  return {
    year: Number(parts.find((p) => p.type === 'year')?.value),
    month: Number(parts.find((p) => p.type === 'month')?.value),
  };
}

function midnightOnFirstOf(
  year: number,
  month: number,
  timezone: string,
): Date {
  const midnightAsUtc = Date.UTC(year, month - 1, 1);
  const firstGuess = new Date(
    midnightAsUtc - utcOffsetInMilliseconds(new Date(midnightAsUtc), timezone),
  );
  // The offset at the guess can differ from the offset at midnight UTC when clocks change.
  return new Date(
    midnightAsUtc - utcOffsetInMilliseconds(firstGuess, timezone),
  );
}

// The month `now` falls in, as seen on a clock in `timezone`: [start, end).
export function currentMonthRange(
  timezone: string,
  now: Date = new Date(),
): { start: Date; end: Date } {
  const { year, month } = yearAndMonthIn(timezone, now);
  const nextMonth =
    month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };
  return {
    start: midnightOnFirstOf(year, month, timezone),
    end: midnightOnFirstOf(nextMonth.year, nextMonth.month, timezone),
  };
}
