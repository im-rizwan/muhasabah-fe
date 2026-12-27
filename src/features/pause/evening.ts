import type { PhoneApp, UseDay } from '../../../modules/pause';
import { shiftDay, type Day } from '@/features/shared/dates';
import type { PauseSettings } from './settings';
import { minutesWords, usageOf } from './usage';

/** From this hour on the day is far enough along to say something about it. */
export const EVENING_FROM = 18;
/** Fewer minutes than this either way is a day like the others. */
const NOTABLE = 10;
/** Whole days the phone has to know before a day is compared with them. */
const ENOUGH = 3;

/** "1 h 20 min on Instagram today, 40 min less than usual." More than usual is said without a word about it. Null when none was opened. */
export function eveningWords(days: readonly UseDay[], apps: readonly PhoneApp[], chosen: Record<string, string>): string | null {
  const use = usageOf(days, apps.filter((a) => a.id in chosen)).filter((u) => u.today > 0);
  if (!use.length) return null;
  const today = use.reduce((n, u) => n + u.today, 0);
  const all = usageOf(days, apps.filter((a) => a.id in chosen));
  const usual = all.reduce((n, u) => n + u.average, 0);
  const names = use.length === 1 ? use[0]!.app.name : 'the apps you chose';
  const said = `${minutesWords(today)} on ${names} today`;
  const known = days.slice(0, -1).filter((d) => Object.keys(d.apps).length > 0).length;
  if (known < ENOUGH) return `${said}.`;
  if (usual - today >= NOTABLE) return `${said}, ${minutesWords(usual - today)} less than usual.`;
  if (today - usual >= NOTABLE) return `${said}. On a usual day it’s ${minutesWords(usual)}.`;
  return `${said}, about as usual.`;
}

const CALM_AFTER = 21;
const ASK_AGAIN_AFTER = 56;
const LITTLE = 20;

/**
 * Whether it's time to ask "do you still need this?": three weeks in, and these
 * apps are open little, or much less than when they began. Asked again only
 * after eight weeks. Returns both figures, or null.
 */
export function calm({ on, began, kept, apps }: Pick<PauseSettings, 'on' | 'began' | 'kept' | 'apps'>, average: number, today: Day): { then: number; now: number } | null {
  if (!on || !began || !Object.keys(apps).length) return null;
  if (today < shiftDay(began.day, CALM_AFTER) || (kept && today < shiftDay(kept, ASK_AGAIN_AFTER))) return null;
  return average <= LITTLE || (began.average > 0 && average <= began.average * 0.6) ? { then: began.average, now: average } : null;
}

export const calmWords = ({ then, now }: { then: number; now: number }): string =>
  now < then ? `The apps you chose are open ${minutesWords(now)} on a usual day, and it was ${minutesWords(then)} when you began. You can keep the pause, or do without it.` : `The apps you chose are open only ${minutesWords(now)} on a usual day. You can keep the pause, or do without it.`;

/** How long the chosen apps are open together, on a usual day. */
export const averageOfChosen = (days: readonly UseDay[], apps: readonly PhoneApp[], chosen: Record<string, string>): number =>
  usageOf(days, apps.filter((a) => a.id in chosen)).reduce((n, u) => n + u.average, 0);

export const isEvening = (now: Date): boolean => now.getHours() >= EVENING_FROM;
