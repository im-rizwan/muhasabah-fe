import type { Href } from 'expo-router';
import type { IconName } from '@/components/ui/Icon';

/**
 * Where the "Log something" sheet and the "Logged today" rows go: each to its
 * own place in Worship, Growth or Plan. Each is one screen with section tabs
 * (`?section=…`); `&log=…` also opens that section's log sheet. When a module
 * adds or changes a route, change its line here (and only here).
 */
export type LogTarget =
  | 'quran'
  | 'dhikr'
  | 'fasting'
  | 'charity'
  | 'study'
  | 'fitness'
  | 'sleep'
  | 'otherPrayer'
  | 'food'
  | 'fitrah'
  | 'skill'
  | 'own'
  | 'task'
  | 'intention';

const worship = (section: 'salah' | 'quran' | 'dhikr' | 'fasting' | 'giving', log = false): Href =>
  `/worship?section=${section}${log ? '&log=1' : ''}` as const;
const growth = (section: 'study' | 'skills' | 'health' | 'lists', log?: string): Href => `/growth?section=${section}${log ? `&log=${log}` : ''}` as Href;
const plan = (section: 'tasks' | 'intentions', log?: string): Href => `/plan?section=${section}${log ? `&log=${log}` : ''}` as Href;

/** From the sheet: straight to logging it. */
export const LOG_ROUTES: Record<LogTarget, Href> = {
  quran: worship('quran', true),
  dhikr: worship('dhikr'),
  fasting: worship('fasting', true),
  charity: worship('giving', true),
  otherPrayer: worship('salah', true),
  study: growth('study', '1'),
  fitness: growth('health', 'move'),
  sleep: growth('health', 'sleep'),
  food: growth('health', 'food'),
  fitrah: growth('health', 'fitrah'),
  skill: growth('skills'),
  own: growth('lists'),
  task: plan('tasks', 'task'),
  intention: plan('intentions', 'hold'),
};

/** A "Logged today" row, already logged: to where it can be seen and changed. */
export const SEE_ROUTES: Record<LogTarget, Href> = {
  quran: worship('quran'),
  dhikr: worship('dhikr'),
  fasting: worship('fasting'),
  charity: worship('giving'),
  otherPrayer: worship('salah'),
  study: growth('study'),
  fitness: growth('health'),
  sleep: growth('health'),
  food: growth('health'),
  fitrah: growth('health'),
  skill: growth('skills'),
  own: growth('lists'),
  task: plan('tasks'),
  intention: plan('intentions'),
};

/** The usual kinds, in the design's order: tiles in the "Log something" sheet, and on a past day's page. */
export const QUICK_TILES: { id: LogTarget; icon: IconName; label: string }[] = [
  { id: 'quran', icon: 'quran', label: 'Quran' },
  { id: 'dhikr', icon: 'dhikr', label: 'Dhikr' },
  { id: 'fasting', icon: 'fasting', label: 'Fast' },
  { id: 'charity', icon: 'charity', label: 'Giving' },
  { id: 'study', icon: 'learn', label: 'Study' },
  { id: 'fitness', icon: 'fitness', label: 'Move' },
  { id: 'sleep', icon: 'sleep', label: 'Sleep' },
];

/** What can be added to a day gone by, on Today and on its page in Rhythm. Dhikr is counted live. */
export const PAST_TILES = QUICK_TILES.filter((t) => t.id !== 'dhikr');

/** Everything that isn't a tile. */
export const MORE_LOG: { id: LogTarget; icon: IconName; title: string; subtitle?: string }[] = [
  { id: 'otherPrayer', icon: 'salah', title: 'Another prayer', subtitle: 'Witr, Duha, Tahajjud and more' },
  { id: 'food', icon: 'health', title: 'Food' },
  { id: 'fitrah', icon: 'check', title: 'Fitrah' },
  { id: 'skill', icon: 'learn', title: 'How a skill is going' },
  { id: 'own', icon: 'tasks', title: 'Something in my lists', subtitle: 'Medicines, measurements, anything of your own' },
];

export const MORE_PLAN: { id: LogTarget; icon: IconName; title: string }[] = [
  { id: 'task', icon: 'tasks', title: 'A task' },
  { id: 'intention', icon: 'intention', title: 'Hold an intention' },
];

/** Settings › Prayer times (this module) and Profile › Where you are (Settings module 13, not built yet). */
export const PRAYER_TIMES_HREF: Href = '/prayer-times';
