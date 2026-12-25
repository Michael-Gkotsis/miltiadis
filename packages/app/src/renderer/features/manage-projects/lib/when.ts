/** On which day of the planner's calendar something was saved. */
export type Day = 'today' | 'yesterday' | 'earlier';

const DAY_MS = 86_400_000;

/** The day of `atMs`, seen at `nowMs`, in the time zone of the computer. */
export function dayOf(atMs: number, nowMs: number): Day {
  const midnight = (ms: number): number => new Date(ms).setHours(0, 0, 0, 0);
  // Rounded: a day with a change of the clock is an hour longer or shorter.
  const days = Math.round((midnight(nowMs) - midnight(atMs)) / DAY_MS);
  if (days === 0) return 'today';
  return days === 1 ? 'yesterday' : 'earlier';
}

/** The time of day, such as "09:41". */
export const timeText = (language: string, atMs: number): string =>
  new Intl.DateTimeFormat(language, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(atMs);

/** The date, such as "20 Dec", with the year when it is not that of `nowMs`. */
export function dateText(language: string, atMs: number, nowMs: number): string {
  const isThisYear = new Date(atMs).getFullYear() === new Date(nowMs).getFullYear();
  return new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : language, {
    day: 'numeric',
    month: 'short',
    ...(isThisYear ? {} : { year: 'numeric' }),
  }).format(atMs);
}
