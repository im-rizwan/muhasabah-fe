import type { Slot } from '@/features/today/prayers';
import type { ReminderSettings } from './settings';

/**
 * How many reminders come: five ready-made choices, from one or two a day to
 * company all day. A level only sets the switches below it, so it isn't kept
 * anywhere: it is read back from them, and changing one makes it nobody's
 * level but the person's own.
 */
export type LevelId = 'one' | 'few' | 'steady' | 'close' | 'always';

/** What a level sets. Never Fajr's call (it can wake someone), a time, a habit, quiet hours or what a question asks: those are theirs at every level. */
type Switches = Pick<ReminderSettings, 'calls' | 'prayers' | 'whole' | 'before' | 'again' | 'ending' | 'greeting' | 'inDay' | 'night' | 'talks'>;

const each = (on: boolean): Record<Slot, boolean> => ({ FAJR: on, ZUHR: on, ASR: on, MAGHRIB: on, ISHA: on });

const FEW: Switches = { calls: each(false), prayers: each(true), whole: false, before: false, again: 'off', ending: false, greeting: false, inDay: 'off', night: false, talks: false };
const STEADY: Switches = { ...FEW, calls: { ...each(true), FAJR: false } };
const CLOSE: Switches = { ...STEADY, again: 'once', greeting: true, inDay: 'once' };

export const LEVELS: Record<LevelId, Switches> = {
  one: { ...FEW, prayers: each(false), whole: true, greeting: true },
  few: FEW,
  steady: STEADY,
  close: CLOSE,
  always: { ...CLOSE, before: true, ending: true, inDay: 'often', night: true, talks: true },
};

/** From the fewest to the most. */
export const LEVEL_IDS: readonly LevelId[] = ['one', 'few', 'steady', 'close', 'always'];

/** The switches of a level, for settings that keep everything else. */
export function atLevel(level: LevelId, settings: ReminderSettings): Partial<ReminderSettings> {
  const next = LEVELS[level];
  return { ...next, calls: { ...next.calls, FAJR: settings.calls.FAJR }, evening: { ...settings.evening, on: true } };
}

/** The level these settings are, or null when they are the person's own. */
export function levelOf(settings: ReminderSettings): LevelId | null {
  if (!settings.evening.on) return null;
  const same = (level: LevelId) => {
    const next = atLevel(level, settings) as Switches;
    return (Object.keys(LEVELS[level]) as (keyof Switches)[]).every((key) => JSON.stringify(inOrder(next[key])) === JSON.stringify(inOrder(settings[key])));
  };
  return LEVEL_IDS.find(same) ?? null;
}
const inOrder = (value: unknown) => (value && typeof value === 'object' ? Object.entries(value).sort(([a], [b]) => a.localeCompare(b)) : value);

/**
 * How much company these settings are: 0 for the prayers and the evening, 1
 * with more through the day, 2 for the most. Someone who stops answering goes
 * down one of these at a time (keptFor in item.ts).
 */
export type Rank = 0 | 1 | 2;
export function rankOf(s: ReminderSettings): Rank {
  if (s.before || s.ending || s.night || s.talks || s.inDay === 'often' || !['off', 'once'].includes(s.again)) return 2;
  return s.again === 'once' || s.inDay === 'once' || (s.greeting && !s.whole) ? 1 : 0;
}

/** "Fewer", pressed on a reminder: the next level down, or the nearest one below settings of their own. */
export function fewer(settings: ReminderSettings): Partial<ReminderSettings> {
  const level = levelOf(settings);
  const below = level ? LEVEL_IDS[Math.max(0, LEVEL_IDS.indexOf(level) - 1)]! : ([Object.values(settings.calls).some(Boolean) ? 'few' : 'one', 'steady', 'close'] as const)[rankOf(settings)];
  return atLevel(below, settings);
}
