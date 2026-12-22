import type { FivePrayer, RoutineKind, RoutinePart, RoutineStep, RoutineUnit } from '@/api/routine';
import type { ListName } from '@/api/lists';
import { EVERY_DAY, FIVE } from './logic';

/**
 * What a routine can begin with: small sizes, on purpose. Each is only a
 * starting point; its size, days and name are the person's to change.
 */
export interface Starter {
  id: string;
  title: string;
  /** What it starts at, in the list ("1 page a day"). */
  hint: string;
  kind: RoutineKind;
  unit: RoutineUnit;
  target: number;
  part: RoutinePart;
  days: readonly number[];
  prayers?: readonly FivePrayer[];
  steps?: readonly RoutineStep[];
  /** The built-in list item it stands for, by name; none found: any of its kind. */
  refName?: string;
  /** Its name is left for the person to write. */
  own?: boolean;
  /** An own one that counts by the name it's given, on its kind's list (a dhikr, a workout). */
  named?: boolean;
  /** Offered on the first page; the rest is one press further, in "Add something else". */
  first?: boolean;
  /** An example of a name, for one of their own. */
  example?: string;
}

export interface StarterGroup {
  title: string;
  starters: readonly Starter[];
}

const base = { days: EVERY_DAY, part: 'ANY' as const, target: 1 };

export const STARTER_GROUPS: readonly StarterGroup[] = [
  {
    title: 'Prayer',
    starters: [
      { ...base, id: 'prayers', title: 'The five prayers', first: true, hint: 'All five, or the ones you’re building', kind: 'PRAYERS', unit: 'PRAYERS', target: 5, prayers: FIVE },
      { ...base, id: 'witr', title: 'Witr', first: true, hint: 'Every night', kind: 'OTHER_PRAYER', unit: 'TIMES', part: 'EVENING', refName: 'Witr' },
      { ...base, id: 'duha', title: 'Duha', hint: 'Every morning', kind: 'OTHER_PRAYER', unit: 'TIMES', part: 'MORNING', refName: 'Duha' },
      { ...base, id: 'prayer-own', title: 'Another prayer', hint: 'Tahajjud, a sunnah, or one of your own', kind: 'OTHER_PRAYER', unit: 'RAKAHS', target: 2, own: true, named: true, example: 'Tahajjud' },
    ],
  },
  {
    title: 'Quran and dhikr',
    starters: [
      { ...base, id: 'quran', title: 'Quran', first: true, hint: '1 page a day', kind: 'QURAN', unit: 'PAGES' },
      { ...base, id: 'morning', title: 'Morning adhkar', first: true, hint: 'Every morning', kind: 'DHIKR', unit: 'TIMES', part: 'MORNING' },
      { ...base, id: 'evening', title: 'Evening adhkar', first: true, hint: 'Every evening', kind: 'DHIKR', unit: 'TIMES', part: 'EVENING' },
      { ...base, id: 'istighfar', title: 'Istighfar', first: true, hint: '33 a day', kind: 'DHIKR', unit: 'COUNT', target: 33, refName: 'Istighfar' },
      { ...base, id: 'dhikr-own', title: 'A dhikr of my own', hint: 'Any words, any number of times', kind: 'DHIKR', unit: 'COUNT', target: 33, own: true, named: true, example: 'Salawat' },
      { ...base, id: 'list', title: 'My own list of adhkar', hint: 'Choose each one and how many times', kind: 'DHIKR', unit: 'STEPS', steps: [], own: true, example: 'My morning adhkar' },
    ],
  },
  {
    title: 'Health and learning',
    starters: [
      { ...base, id: 'move', title: 'Move', first: true, hint: '15 minutes a day', kind: 'MOVEMENT', unit: 'MINUTES', target: 15 },
      { ...base, id: 'workout-own', title: 'A workout of my own', hint: 'Gym, a run, a sport', kind: 'MOVEMENT', unit: 'MINUTES', target: 30, own: true, named: true, example: 'Gym' },
      { ...base, id: 'study', title: 'Learn', first: true, hint: '10 minutes a day', kind: 'STUDY', unit: 'MINUTES', target: 10 },
    ],
  },
  {
    title: 'More good habits',
    starters: [
      { ...base, id: 'fast', title: 'Fast', hint: 'Mondays and Thursdays', kind: 'FASTING', unit: 'TIMES', days: [1, 4] },
      { ...base, id: 'charity', title: 'Give something', hint: 'Fridays', kind: 'CHARITY', unit: 'TIMES', days: [5] },
      { ...base, id: 'own', title: 'Something of my own', hint: 'Any habit, with its own amount and days', kind: 'CUSTOM', unit: 'TIMES', own: true, example: 'Read before bed' },
    ],
  },
];

export const STARTERS: readonly Starter[] = STARTER_GROUPS.flatMap((g) => g.starters);

/** Offered on the first page, ready to tick: a few, and nothing that needs writing first. */
export const FIRST_GROUPS: readonly StarterGroup[] = STARTER_GROUPS.map((g) => ({ ...g, starters: g.starters.filter((s) => s.first) })).filter((g) => g.starters.length > 0);
export const FIRST_STARTERS: readonly Starter[] = FIRST_GROUPS.flatMap((g) => g.starters);

export const starterOf = (id: string): Starter => STARTERS.find((s) => s.id === id)!;

/** The person's list each kind's items come from; none for the kinds with nothing to choose. */
export const LIST_OF: Partial<Record<RoutineKind, ListName>> = {
  DHIKR: 'dhikr-types',
  OTHER_PRAYER: 'other-prayer-types',
  FASTING: 'fasting-types',
  CHARITY: 'charity-types',
  STUDY: 'islamic-study-subjects',
  MOVEMENT: 'fitness-activities',
};

/** The words for "it counts whichever one you log". */
export const ANY_OF: Partial<Record<RoutineKind, string>> = {
  DHIKR: 'Any dhikr',
  OTHER_PRAYER: 'Any other prayer',
  FASTING: 'Any fast',
  CHARITY: 'Any giving',
  STUDY: 'Any subject',
  MOVEMENT: 'Any movement',
};

/** The words for "it counts by the name you gave it". */
export const NEW_REF: Partial<Record<RoutineKind, string>> = {
  DHIKR: 'Its own name, added to your dhikr',
  OTHER_PRAYER: 'Its own name, added to your prayers',
  FASTING: 'Its own name, added to your fasts',
  CHARITY: 'Its own name, added to your giving',
  STUDY: 'Its own name, added to your subjects',
  MOVEMENT: 'Its own name, added to your movement',
};

/**
 * What an item with nothing chosen counts. Morning and evening adhkar are done
 * or not, and no one dhikr says which: those count when they're ticked (credit.ts).
 */
export const anyWords = (d: { kind: RoutineKind; unit: RoutineUnit }): string | undefined =>
  d.kind === 'DHIKR' && d.unit === 'TIMES' ? 'Only when you tick it' : ANY_OF[d.kind];

/** For how long to try it: a goal with a last day, or no end. */
export type Period = 'none' | 'week' | 'fortnight' | 'month';
export const PERIODS: readonly { value: Period; label: string; days: number }[] = [
  { value: 'week', label: 'One week', days: 7 },
  { value: 'fortnight', label: 'Two weeks', days: 14 },
  { value: 'month', label: 'A month', days: 30 },
  { value: 'none', label: 'No end', days: 0 },
];
