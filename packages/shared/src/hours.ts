/** Times are "HH:MM". A `to` at or before `from` runs past midnight; equal times mean all day. */
export interface OpenSpan { from: string; to: string }
/** Seven days, Monday first. An empty list is a closed day. */
export type WeeklyHours = OpenSpan[][];

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function isOpen(hours: WeeklyHours, timezone: string, now = new Date()): boolean {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: timezone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(now).map((p) => [p.type, p.value]),
  );
  const today = DAYS.indexOf(parts.weekday!);
  const time = Number(parts.hour) * 60 + Number(parts.minute);
  const opensToday = (hours[today] ?? []).some(({ from, to }) => {
    const [start, end] = [minutes(from), minutes(to)];
    return time >= start && (end <= start || time < end);
  });
  const stillOpenFromYesterday = (hours[(today + 6) % 7] ?? []).some(({ from, to }) => minutes(to) <= minutes(from) && time < minutes(to));
  return opensToday || stillOpenFromYesterday;
}
