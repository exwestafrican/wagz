export const NIGERIA_TIMEZONE = 'Africa/Lagos';

const nigeriaCalendar = new Intl.DateTimeFormat('en-GB', {
  timeZone: NIGERIA_TIMEZONE,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});

// Rides happen in Nigeria, so the day a ride falls on is the calendar day there,
// not on the server's clock or in UTC.
export function calendarDayInNigeria(instant: Date): Date {
  const parts = nigeriaCalendar.formatToParts(instant);
  const part = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value);
  return new Date(part('year'), part('month') - 1, part('day'));
}
