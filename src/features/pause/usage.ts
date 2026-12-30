import type { PhoneApp, UseDay } from '../../../modules/pause';

/** How long an app was open on the day that is looked at, and on a usual day. Minutes. */
export interface AppUse {
  app: PhoneApp;
  minutes: number;
  usual: number;
}

const sum = (numbers: readonly number[]) => numbers.reduce((a, b) => a + b, 0);

/** Days before anything was noted don't pull a usual day down. Today isn't over, so it only counts when it's all there is. */
function whole(days: readonly UseDay[]): readonly UseDay[] {
  const known = days.filter((d) => sum(Object.values(d.apps)) > 0);
  const before = known.slice(0, -1);
  const isToday = known.length > 0 && known[known.length - 1] === days[days.length - 1];
  return isToday && before.length ? before : known;
}

const usualOf = (past: readonly UseDay[], id: string) => (past.length ? Math.round(sum(past.map((d) => d.apps[id] ?? 0)) / past.length) : 0);

/** Every app, the longest open on that day first. */
export function usageOn(day: UseDay | undefined, days: readonly UseDay[], apps: readonly PhoneApp[]): AppUse[] {
  const past = whole(days);
  return apps.map((app) => ({ app, minutes: day?.apps[app.id] ?? 0, usual: usualOf(past, app.id) })).sort((a, b) => b.minutes - a.minutes || b.usual - a.usual || a.app.name.localeCompare(b.app.name));
}

export const totalOf = (day: UseDay | undefined): number => sum(Object.values(day?.apps ?? {}));

/** Null until the phone knows a whole day: today alone isn't usual. */
export function usualDay(days: readonly UseDay[]): number | null {
  const past = whole(days);
  return past.length && past[0] !== days[days.length - 1] ? Math.round(sum(past.map(totalOf)) / past.length) : null;
}

/** "45 min", "3 h", "3 h 10 min". */
export function minutesWords(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** How often they decided not to open an app, on a day. */
export function decidedNot(json: string, day: string): number {
  try {
    return (JSON.parse(json) as Record<string, number>)[day] ?? 0;
  } catch {
    return 0;
  }
}
