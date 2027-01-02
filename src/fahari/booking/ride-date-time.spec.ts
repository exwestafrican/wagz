import {
  differenceInCalendarDaysInTimeZone,
  rideDateTimeToUtc,
} from '@/fahari/booking/ride-date-time';

describe('rideDateTimeToUtc', () => {
  it('reads a picked Lagos date-time as that wall clock and returns UTC', () => {
    expect(
      rideDateTimeToUtc('2026-12-26T00:00:00', 'Africa/Lagos').toISOString(),
    ).toBe('2026-12-25T23:00:00.000Z');
    expect(
      rideDateTimeToUtc('2026-12-26T14:00:00', 'Africa/Lagos').toISOString(),
    ).toBe('2026-12-26T13:00:00.000Z');
  });

  it('keeps a UTC instant that already includes Z', () => {
    expect(
      rideDateTimeToUtc(
        '2026-12-25T23:00:00.000Z',
        'Africa/Lagos',
      ).toISOString(),
    ).toBe('2026-12-25T23:00:00.000Z');
  });

  it('keeps a date-time that already includes an offset', () => {
    expect(
      rideDateTimeToUtc(
        '2026-12-26T00:00:00+01:00',
        'Africa/Lagos',
      ).toISOString(),
    ).toBe('2026-12-25T23:00:00.000Z');
  });
});

describe('differenceInCalendarDaysInTimeZone', () => {
  it('counts 00:00 WAT and 14:00 WAT on 26 Dec 2026 as the same calendar day', () => {
    const pickupDateTime = new Date('2026-12-25T23:00:00.000Z');
    const departureDateTime = new Date('2026-12-26T13:00:00.000Z');

    expect(
      differenceInCalendarDaysInTimeZone(
        departureDateTime,
        pickupDateTime,
        'Africa/Lagos',
      ),
    ).toBe(0);
  });
});
