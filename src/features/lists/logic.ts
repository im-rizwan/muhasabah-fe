import type { IconName } from '@/components/ui/Icon';
import type { CustomItem, ListName } from '@/api/lists';

export interface ListConfig {
  list: ListName;
  /** The row on Your lists and the list's own title. */
  title: string;
  icon: IconName;
  /** "Add a dhikr" (the button and the add sheet's title). */
  addLabel: string;
  /** What its logs are called: "It’s in 14 dhikr logs". */
  logNoun: string;
}

/** LS-Lists, in the design's order. */
export const LISTS: ListConfig[] = [
  { list: 'prayer-locations', title: 'Places you pray', icon: 'location', addLabel: 'Add a place', logNoun: 'prayer' },
  { list: 'other-prayer-types', title: 'Other prayers', icon: 'salah', addLabel: 'Add a prayer', logNoun: 'prayer' },
  { list: 'dhikr-types', title: 'Dhikr', icon: 'dhikr', addLabel: 'Add a dhikr', logNoun: 'dhikr' },
  { list: 'fasting-types', title: 'Fasts', icon: 'fasting', addLabel: 'Add a fast', logNoun: 'fast' },
  { list: 'charity-types', title: 'Giving', icon: 'charity', addLabel: 'Add a kind of giving', logNoun: 'giving' },
  { list: 'islamic-study-subjects', title: 'Study subjects', icon: 'learn', addLabel: 'Add a subject', logNoun: 'study' },
  { list: 'study-modes', title: 'Ways of studying', icon: 'learn', addLabel: 'Add a way of studying', logNoun: 'study' },
  { list: 'fitness-activities', title: 'Movement', icon: 'fitness', addLabel: 'Add a kind of movement', logNoun: 'movement' },
  { list: 'nutrition-foods', title: 'Food', icon: 'health', addLabel: 'Add a food', logNoun: 'food' },
  { list: 'fitrah-practices', title: 'Fitrah practices', icon: 'check', addLabel: 'Add a practice', logNoun: 'fitrah' },
];

export const configOf = (list: ListName): ListConfig => LISTS.find((c) => c.list === list)!;

export const NAME_MIN = 2;
export const NAME_MAX = 100;
export const NAME_HELPER = `${NAME_MIN} to ${NAME_MAX} characters`;

/** "  Black   seed " → "Black seed" (the API trims and folds spaces the same way). */
export function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

export const sameName = (a: string, b: string) => cleanName(a).toLowerCase() === cleanName(b).toLowerCase();

export interface SplitList {
  builtIn: CustomItem[];
  yours: CustomItem[];
  archived: CustomItem[];
}

/** Built in (locked), yours, and yours archived (PROPOSED: kept on logs, brought back from here). */
export function splitList(items: CustomItem[] | undefined): SplitList {
  const out: SplitList = { builtIn: [], yours: [], archived: [] };
  for (const i of items ?? []) {
    if (i.isDefault) out.builtIn.push(i);
    else if (i.archivedAt) out.archived.push(i);
    else out.yours.push(i);
  }
  return out;
}

/** What the list offers when logging: everything not archived (LS-Lists' count). */
export const shownCount = (items: CustomItem[] | undefined) => (items ?? []).filter((i) => !i.archivedAt).length;

/** "In 14 logs", "In 1 log", "Not used yet". */
export function usedLine(n: number | undefined): string {
  if (!n) return 'Not used yet';
  return n === 1 ? 'In 1 log' : `In ${n} logs`;
}

/** "It’s in 14 dhikr logs." (LS-Item-in-use). */
export function inLogsLine(n: number, noun: string): string {
  return n === 1 ? `It’s in 1 ${noun} log.` : `It’s in ${n} ${noun} logs.`;
}

export type NameProblem = { kind: 'length'; message: string } | { kind: 'taken'; message: string } | { kind: 'archived'; item: CustomItem };

export const TAKEN = 'That’s already in your list';

/**
 * Checks a name before it is sent (the API also says 409): its length, and
 * whether it is already on the list, built in or theirs, ignoring case. A
 * name of theirs that they archived is offered back instead.
 */
export function nameProblem(name: string, items: CustomItem[] | undefined, editing?: string): NameProblem | null {
  const clean = cleanName(name);
  if (clean.length < NAME_MIN || clean.length > NAME_MAX) return { kind: 'length', message: NAME_HELPER };
  const same = (items ?? []).find((i) => i.id !== editing && sameName(i.name, clean));
  if (!same) return null;
  if (same.archivedAt && !same.isDefault && !editing) return { kind: 'archived', item: same };
  return { kind: 'taken', message: TAKEN };
}
