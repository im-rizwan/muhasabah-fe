import type { PhoneApp, UseDay } from '../../../modules/pause';

/** How long an app was open: today, and on an average day of those the phone still knows. */
export interface AppUse {
  app: PhoneApp;
  today: number;
  average: number;
}

/** From here on an app is worth a word: half an hour on an average day. */
export const MUCH = 30;
/** Kinds that people ask for help with. A map or a bank app is never suggested, however long it is open. */
const SUGGESTED: ReadonlySet<PhoneApp['kind']> = new Set(['social', 'video', 'game', 'news']);
/** Android leaves the kind to the app's maker, and these are often left without one. */
const KNOWN = ['com.instagram.android', 'com.facebook.katana', 'com.twitter.android', 'com.zhiliaoapp.musically', 'com.google.android.youtube', 'com.snapchat.android', 'com.reddit.frontpage', 'com.instagram.barcelona', 'com.netflix.mediaclient'];

const sum = (numbers: readonly number[]) => numbers.reduce((a, b) => a + b, 0);

/** Days before anything was noted don't pull the average down. Today isn't over, so it only counts when it's all there is. */
function whole(days: readonly UseDay[]): readonly UseDay[] {
  const known = days.filter((d) => sum(Object.values(d.apps)) > 0);
  const before = known.slice(0, -1);
  const isToday = known.length > 0 && known[known.length - 1] === days[days.length - 1];
  return isToday && before.length ? before : known;
}

export function usageOf(days: readonly UseDay[], apps: readonly PhoneApp[]): AppUse[] {
  const past = whole(days);
  const today = days[days.length - 1]?.apps ?? {};
  return apps
    .map((app) => ({ app, today: today[app.id] ?? 0, average: past.length ? Math.round(sum(past.map((d) => d.apps[app.id] ?? 0)) / past.length) : 0 }))
    .sort((a, b) => b.average - a.average || b.today - a.today || a.app.name.localeCompare(b.app.name));
}

export const totalOf = (day: UseDay | undefined): number => sum(Object.values(day?.apps ?? {}));
export function averageOf(days: readonly UseDay[]): number {
  const past = whole(days);
  return past.length ? Math.round(sum(past.map(totalOf)) / past.length) : 0;
}

/** The one app to say something about: opened a lot, of a kind people want help with, and not chosen yet. */
export function suggest(use: readonly AppUse[], chosen: Record<string, string>): AppUse | null {
  return use.find(({ app, average }) => average >= MUCH && app.canPause && !(app.id in chosen) && (SUGGESTED.has(app.kind) || KNOWN.includes(app.id))) ?? null;
}

/** "45 min", "3 h", "3 h 10 min". */
export function minutesWords(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** How often they left an app for now, in the seven days up to `day`. */
export function turnedBack(json: string, from: string): number {
  try {
    return sum(Object.entries(JSON.parse(json) as Record<string, number>).filter(([day]) => day >= from).map(([, n]) => n));
  } catch {
    return 0;
  }
}
