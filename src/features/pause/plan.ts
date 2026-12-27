import reference from '@/ledger/reference.json';
import type { Day } from '@/features/shared/dates';
import { colors } from '@/theme/tokens.generated';
import { limitsOf } from './limits';
import { NIGHT, type Hours } from './night';
import type { PrayerTime } from './prayers';
import { SEASON_NAME } from './season';
import type { PauseSettings } from './settings';
import { PAUSE_VERSES } from './verses';
import { ASK, BREATH, DHIKR, INSTEAD, INVITE, NOTIFICATION, PAUSE, SEASON_BEGINS } from './words';

/** What modules/pause reads. All it shows and does comes from here; it holds no words and no rules about worship. */
export interface NativePlan {
  on: boolean;
  /** Package → name. */
  apps: Record<string, string>;
  /** Milliseconds, all three. */
  wait: number;
  after: number;
  again: number;
  /** Package → milliseconds a day. */
  limits: Record<string, number>;
  /** Apps with a limit and no pause. */
  noPause: string[];
  prayers: PrayerKnown | null;
  /** When pauses come; null all day. */
  hours: Hours | null;
  /** The days it is on at all; null all year round. `begins` is said on the first morning. */
  season: { from: Day; until: Day; begins: string } | null;
  /** What to do in its place, by day. */
  instead: { days: Record<Day, string[]>; words: string; page: string } | null;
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

/** What the pause goes by that isn't a setting: read from what the app has at hand. */
export interface Known {
  prayers: PrayerKnown | null;
  nights: Hours['spans'];
  instead: Record<Day, string[]>;
}
export const NOTHING_KNOWN: Known = { prayers: null, nights: [], instead: {} };

export type Card =
  | { kind: 'breath'; in: string; out: string; body: string }
  | { kind: 'dhikr'; arabic: string; title: string; times: number; of: string; done: string; press: string; invite: string }
  | { kind: 'verse'; body: string; source: string; invite: string }
  | { kind: 'words'; body: string }
  | ({ kind: 'ask' } & typeof ASK);

const SECOND = 1000;
const MINUTE = 60 * SECOND;

/** The dhikr the app starts everyone with, with their Arabic. */
export const DHIKRS = reference.lists.dhikrType as readonly { name: string; arabicText: string }[];

const USED = ['canvas', 'ink', 'inkMuted', 'accent', 'accentSoft', 'onAccent'] as const;
const palette = (id: 'light' | 'dark') => Object.fromEntries(USED.map((name) => [name, colors[id][name]]));

const breath: Card = { kind: 'breath', ...BREATH };

export function cardsFor({ offer, dhikr, words }: Pick<PauseSettings, 'offer' | 'dhikr' | 'words'>): Card[] {
  if (offer === 'dhikr') {
    const one = DHIKRS.find((d) => d.name === dhikr.name) ?? DHIKRS[0];
    const of = dhikr.times === 1 ? DHIKR.once : DHIKR.of.replace('{times}', String(dhikr.times));
    return [{ kind: 'dhikr', arabic: one.arabicText, title: one.name, times: dhikr.times, of, done: DHIKR.done, press: DHIKR.press, invite: INVITE }];
  }
  if (offer === 'ask') return [{ kind: 'ask', ...ASK }];
  if (offer === 'verse') return PAUSE_VERSES.map((v) => ({ kind: 'verse', body: v.text, source: v.reference, invite: INVITE }));
  // Nothing written yet: a breath, so that the page is never empty
  if (offer === 'words' && words.trim()) return [{ kind: 'words', body: words.trim() }];
  return [breath];
}

export const planFrom = (s: PauseSettings, known: Known = NOTHING_KNOWN): NativePlan => ({
  on: s.on,
  apps: s.apps,
  wait: s.wait * SECOND,
  after: s.after * MINUTE,
  again: s.again * MINUTE,
  limits: Object.fromEntries(Object.entries(limitsOf(s, null)).map(([id, minutes]) => [id, minutes * MINUTE])),
  noPause: s.noPause.filter((id) => id in s.apps),
  prayers: s.prayers ? known.prayers : null,
  hours: s.night ? { spans: known.nights, otherwise: NIGHT } : null,
  season: s.season && { from: s.season.from, until: s.season.until, begins: SEASON_BEGINS.replace('{season}', SEASON_NAME[s.season.kind]) },
  instead: s.instead ? { days: known.instead, ...INSTEAD } : null,
  cards: cardsFor(s),
  words: PAUSE,
  notification: NOTIFICATION,
  colors: { light: palette('light'), dark: palette('dark') },
});
