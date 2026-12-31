import reference from '@/ledger/reference.json';
import { colors } from '@/theme/tokens.generated';
import type { PrayerTime } from './prayers';
import { longTime } from './rules';
import type { PauseSettings } from './settings';
import { PAUSE_VERSES } from './verses';
import { DHIKR, LIMIT_TITLE, NOTIFICATION, PAUSE } from './words';

/** What modules/pause reads. All it shows and does comes from here; it holds no words and no rules about worship. */
export interface NativePlan {
  on: boolean;
  /** Package → name. */
  apps: Record<string, string>;
  /** Milliseconds, all three: until they can go on; how soon they can come back without being asked; and how much "more" is. */
  wait: number;
  again: number;
  more: number;
  /** Package → milliseconds a day. An app with a limit doesn't ask first. */
  limits: Record<string, number>;
  /** Package → "Your 30 minutes for today are over". */
  limitTitles: Record<string, string>;
  prayers: PrayerKnown | null;
  /** One of these each time. */
  cards: Card[];
  words: typeof PAUSE;
  notification: typeof NOTIFICATION;
  colors: Record<'light' | 'dark', Record<string, string>>;
}

/** When each prayer is in, and which of today's are logged. */
export interface PrayerKnown {
  times: PrayerTime[];
  done: string[];
}

export type Card =
  | { kind: 'breath' }
  | { kind: 'dhikr'; arabic: string; title: string; line: string }
  | { kind: 'verse'; body: string; source: string }
  | { kind: 'words'; body: string };

const SECOND = 1000;
const MINUTE = 60 * SECOND;
/** The same whatever is offered, so that nothing is said or read to get on faster. */
const WAIT = 5 * SECOND;
/** They only looked something up elsewhere. The app's page names it, too. */
export const AGAIN_MINUTES = 10;
const MORE_MINUTES = 10;

/** The dhikr the app starts everyone with, with their Arabic. */
export const DHIKRS = reference.lists.dhikrType as readonly { name: string; arabicText: string }[];

const USED = ['canvas', 'ink', 'inkMuted', 'accent', 'accentSoft', 'onAccent'] as const;
const palette = (id: 'light' | 'dark') => Object.fromEntries(USED.map((name) => [name, colors[id][name]]));

export function cardsFor({ offer, dhikr, words }: Pick<PauseSettings, 'offer' | 'dhikr' | 'words'>): Card[] {
  if (offer === 'dhikr') {
    const one = DHIKRS.find((d) => d.name === dhikr.name) ?? DHIKRS[0];
    return [{ kind: 'dhikr', arabic: one.arabicText, title: one.name, line: dhikr.times === 1 ? DHIKR.once : DHIKR.times.replace('{n}', String(dhikr.times)) }];
  }
  if (offer === 'verse') return PAUSE_VERSES.map((v) => ({ kind: 'verse', body: v.text, source: v.reference }));
  // Nothing written yet: the circle, so that the page is never empty
  if (offer === 'words' && words.trim()) return [{ kind: 'words', body: words.trim() }];
  return [{ kind: 'breath' }];
}

const limitTitle = (minutes: number) => LIMIT_TITLE[minutes === 60 ? 'one' : 'many'].replace('{time}', longTime(minutes));

/** The limits with what their page says. */
export const limitsOf = ({ limits }: Pick<PauseSettings, 'limits'>): Record<string, { minutes: number; title: string }> =>
  Object.fromEntries(Object.entries(limits).map(([id, minutes]) => [id, { minutes, title: limitTitle(minutes) }]));

export const planFrom = (s: PauseSettings, prayers: PrayerKnown | null = null): NativePlan => ({
  on: s.on,
  apps: s.apps,
  wait: WAIT,
  again: AGAIN_MINUTES * MINUTE,
  more: MORE_MINUTES * MINUTE,
  limits: Object.fromEntries(Object.entries(s.limits).map(([id, minutes]) => [id, minutes * MINUTE])),
  limitTitles: Object.fromEntries(Object.entries(s.limits).map(([id, minutes]) => [id, limitTitle(minutes)])),
  prayers: s.prayers ? prayers : null,
  cards: cardsFor(s),
  words: PAUSE,
  notification: NOTIFICATION,
  colors: { light: palette('light'), dark: palette('dark') },
});
