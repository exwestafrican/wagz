import { currentMonthRange } from '@/envoye/invoices/month-range';

describe('currentMonthRange', () => {
  it('starts and ends the month at midnight on the workspace clock', () => {
    // Lagos is one hour ahead of UTC all year.
    const range = currentMonthRange(
      'Africa/Lagos',
      new Date('2027-03-15T12:00:00.000Z'),
    );

    expect(range.start.toISOString()).toEqual('2027-02-28T23:00:00.000Z');
    expect(range.end.toISOString()).toEqual('2027-03-31T23:00:00.000Z');
  });

  it('uses the month the workspace is in, not the month UTC is in', () => {
    // 23:30 UTC on Jan 31 is already Feb 1 in Lagos.
    const range = currentMonthRange(
      'Africa/Lagos',
      new Date('2027-01-31T23:30:00.000Z'),
    );

    expect(range.start.toISOString()).toEqual('2027-01-31T23:00:00.000Z');
    expect(range.end.toISOString()).toEqual('2027-02-28T23:00:00.000Z');
  });

  it('rolls over into the next year in December', () => {
    const range = currentMonthRange(
      'Africa/Lagos',
      new Date('2026-12-07T10:00:00.000Z'),
    );

    expect(range.start.toISOString()).toEqual('2026-11-30T23:00:00.000Z');
    expect(range.end.toISOString()).toEqual('2026-12-31T23:00:00.000Z');
  });

  it('handles a month in which the clocks change', () => {
    // New York moves from UTC-5 to UTC-4 on 14 March 2027.
    const range = currentMonthRange(
      'America/New_York',
      new Date('2027-03-20T12:00:00.000Z'),
    );

    expect(range.start.toISOString()).toEqual('2027-03-01T05:00:00.000Z');
    expect(range.end.toISOString()).toEqual('2027-04-01T04:00:00.000Z');
  });
});
