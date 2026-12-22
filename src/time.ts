const TIME_ZONE = 'Asia/Manila';
const OFFSET_MS = 8 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;

const dateTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit' });
const dayLabel = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' });

export const formatDateTime = (date: Date) => dateTime.format(date);
export const formatClock = (date: Date) => clock.format(date);

/** The Philippine calendar day as YYYY-MM-DD. The Philippines has no daylight saving time, so +8 always holds. */
export const toDay = (date: Date) => new Date(date.getTime() + OFFSET_MS).toISOString().slice(0, 10);
export const startOfDay = (day: string) => new Date(Date.parse(day) - OFFSET_MS);
export const formatDay = (day: string) => dayLabel.format(new Date(day));

/** The last `count` days, oldest first, ending today. */
export function lastDays(now: Date, count: number): string[] {
  return Array.from({ length: count }, (_, index) => toDay(new Date(now.getTime() - (count - 1 - index) * DAY_MS)));
}

export function formatDuration(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  const parts = [
    { count: Math.floor(minutes / 1440), unit: 'day' },
    { count: Math.floor((minutes % 1440) / 60), unit: 'hour' },
    { count: minutes % 60, unit: 'minute' },
  ];
  return parts
    .filter(part => part.count > 0)
    .slice(0, 2)
    .map(({ count, unit }) => `${count} ${unit}${count === 1 ? '' : 's'}`)
    .join(' ');
}
