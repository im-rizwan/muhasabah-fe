import type { Href } from 'expo-router';
import type { IconName } from '@/components/ui/Icon';

/**
 * Where Today's quick-log tiles, "Also today" rows and the More sheet go.
 * The log flows belong to the Worship (05–08) and Growth (09–12) modules.
 *
 * Worship (module M3) is one screen with section tabs: `/worship?section=…`
 * opens a part, and `&log=1` also opens the log sheet of Fasts and Giving.
 * Growth (09–12) has no routes yet, so its targets go to the Growth tab for
 * now. When a module adds or changes a route, change its line here (and only
 * here).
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
  | 'task'
  | 'intention';

const worship = (section: 'salah' | 'quran' | 'dhikr' | 'fasting' | 'giving', log = false): Href =>
  `/worship?section=${section}${log ? '&log=1' : ''}` as Href;
const GROWTH: Href = '/growth';

export const LOG_ROUTES: Record<LogTarget, Href> = {
  quran: worship('quran'),
  dhikr: worship('dhikr'),
  fasting: worship('fasting', true),
  charity: worship('giving', true),
  otherPrayer: worship('salah'),
  study: GROWTH,
  fitness: GROWTH,
  sleep: GROWTH,
  food: GROWTH,
  fitrah: GROWTH,
  skill: GROWTH,
  // Growth › Intentions (page 11), with the Add a task or Hold an intention sheet open
  task: '/growth?section=intentions&log=task' as Href,
  intention: '/growth?section=intentions&log=hold' as Href,
};

/** TD-Today's tiles, in the design's order. "more" opens the More sheet. */
export const QUICK_TILES: { id: LogTarget | 'more'; icon: IconName; label: string }[] = [
  { id: 'quran', icon: 'quran', label: 'Quran' },
  { id: 'dhikr', icon: 'dhikr', label: 'Dhikr' },
  { id: 'fasting', icon: 'fasting', label: 'Fast' },
  { id: 'charity', icon: 'charity', label: 'Charity' },
  { id: 'study', icon: 'learn', label: 'Study' },
  { id: 'fitness', icon: 'fitness', label: 'Move' },
  { id: 'sleep', icon: 'sleep', label: 'Sleep' },
  { id: 'more', icon: 'more', label: 'More' },
];

/** TD-More: everything that isn't a tile. */
export const MORE_LOG: { id: LogTarget; icon: IconName; title: string; subtitle?: string }[] = [
  { id: 'otherPrayer', icon: 'salah', title: 'Another prayer', subtitle: 'Witr, Duha, Tahajjud and more' },
  { id: 'charity', icon: 'charity', title: 'Giving' },
  { id: 'food', icon: 'health', title: 'Food' },
  { id: 'fitrah', icon: 'check', title: 'Fitrah' },
  { id: 'skill', icon: 'learn', title: 'How a skill is going' },
];

export const MORE_PLAN: { id: LogTarget; icon: IconName; title: string }[] = [
  { id: 'task', icon: 'tasks', title: 'A task' },
  { id: 'intention', icon: 'intention', title: 'Hold an intention' },
];

/** Settings › Prayer times (this module) and Profile › Where you are (Settings module 13, not built yet). */
export const PRAYER_TIMES_HREF: Href = '/prayer-times';
