import type { Named } from './record';
import reference from './reference.json';

/**
 * What is the same for everyone: the fixed choices, the surahs and the
 * built-in items of each list. The server's catalogue is the source; this is
 * the copy the app starts with, so it never has to wait for one.
 *
 * An entry names a built-in item by its key (`dhikr.subhanallah`), and a fixed
 * choice by its name (`PRAYED_ON_TIME`). A key never changes, whatever the
 * item is called later, because every entry ever made may hold it.
 */
export const LISTS = {
  'prayer-locations': { model: 'prayerLocation', key: 'place', label: 'Prayer location' },
  'other-prayer-types': { model: 'otherPrayerType', key: 'prayer', label: 'Other prayer type' },
  'dhikr-types': { model: 'dhikrType', key: 'dhikr', label: 'Dhikr type' },
  'fasting-types': { model: 'fastingType', key: 'fast', label: 'Fasting type' },
  'charity-types': { model: 'charityType', key: 'giving', label: 'Charity type' },
  'islamic-study-subjects': { model: 'islamicStudySubject', key: 'subject', label: 'Islamic study subject' },
  'study-modes': { model: 'studyMode', key: 'mode', label: 'Study mode' },
  'fitness-activities': { model: 'fitnessActivity', key: 'activity', label: 'Fitness activity' },
  'nutrition-foods': { model: 'nutritionFood', key: 'food', label: 'Nutrition food' },
  'fitrah-practices': { model: 'fitrahPractice', key: 'fitrah', label: 'Fitrah practice' },
} as const;
export type ListName = keyof typeof LISTS;
export const LIST_NAMES = Object.keys(LISTS) as ListName[];

export interface BuiltIn extends Named {
  isDefault: true;
  arabicText?: string | null;
  requiresRakahCount?: boolean;
  /** Not offered any more. Old entries still show its name. */
  retired?: boolean;
}

/** "Monday or Thursday" is `fast.monday-or-thursday`. Written out in catalogue.test.ts, so a new name can't move a key. */
const keyOf = (list: ListName, name: string) => `${LISTS[list].key}.${name.toLowerCase().replace(/[^a-z]+/g, '-').replace(/-$/, '')}`;

/** Offered in the first release and not since. An old entry may still name one. */
const RETIRED: Partial<Record<ListName, string[]>> = {
  'prayer-locations': ['Home (Jamaah)'],
  'other-prayer-types': ['Eid'],
  'islamic-study-subjects': ['Fiqh', 'Islamic History'],
  'study-modes': ['Online Course'],
  'fitness-activities': ['Horse Riding'],
  'fitrah-practices': ['Ghusl'],
};

export const BUILT_IN: Record<ListName, readonly BuiltIn[]> = Object.fromEntries(
  LIST_NAMES.map((list) => [
    list,
    [
      ...(reference.lists as Record<string, { name: string; arabicText?: string; requiresRakahCount?: boolean }[]>)[LISTS[list].model]!.map((item) => ({ ...item, id: keyOf(list, item.name), isDefault: true })),
      ...(RETIRED[list] ?? []).map((name) => ({ id: keyOf(list, name), name, isDefault: true, retired: true })),
    ],
  ]),
) as unknown as Record<ListName, readonly BuiltIn[]>;

const choices = (...rows: [name: string, label: string][]) => rows.map(([name, label], i) => ({ id: name, name, label, sortOrder: i + 1 }));
export const CHOICES = {
  'prayer-statuses': choices(['PRAYED_ON_TIME', 'Prayed on Time'], ['PRAYED_LATE', 'Prayed Late'], ['QADA', 'Qada'], ['MISSED', 'Missed']),
  'quran-activity-types': choices(['RECITATION', 'Recitation'], ['MEMORIZATION', 'Memorization'], ['REVISION', 'Revision'], ['TAFSIR', 'Tafsir'], ['TRANSLATION', 'Translation'], ['LISTENING', 'Listening']),
  'task-priorities': choices(['HIGH', 'High'], ['MEDIUM', 'Medium'], ['LOW', 'Low']),
  'task-statuses': choices(['NOT_STARTED', 'Not Started'], ['IN_PROGRESS', 'In Progress'], ['COMPLETED', 'Completed']),
  'fitness-intensities': choices(['LOW', 'Low'], ['MEDIUM', 'Medium'], ['HIGH', 'High']),
} as const;
export type ChoiceName = keyof typeof CHOICES;

export interface Surah {
  number: number;
  name: string;
  arabicName: string;
  meaning: string;
  verseCount: number;
  juzStart: number;
  juzEnd: number;
}
export const SURAHS: readonly Surah[] = (reference.surahs as [string, string, string, number, number, number][]).map(([name, arabicName, meaning, verseCount, juzStart, juzEnd], i) => ({ number: i + 1, name, arabicName, meaning, verseCount, juzStart, juzEnd }));
export const surah = (number: number): Surah | undefined => SURAHS[number - 1];
export const COUNTRIES = (reference.countries as [string, string][]).map(([name, code]) => ({ name, code }));
