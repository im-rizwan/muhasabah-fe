import type { DayItem } from '@/features/routine/logic';
import { progressWords } from '@/features/routine/logic';

/**
 * Every word a reminder says, in one place, so it can be read as a whole.
 *
 * They ask, once, and offer hope: never "you haven't", "you missed", "don't
 * forget", "last chance", or how many of anything was missed. Nothing here is
 * Quran or hadith: a phone may cut a line anywhere, and it is swiped away with
 * the rest. The page behind an encouragement (WayBackScreen) shows the verse whole.
 */

export const APP_NAME = 'Muhasabah';

/** On a lock screen that hides what notifications say, and for people who choose it always. */
export const DISCREET = { title: APP_NAME, body: 'A moment for you' } as const;

/** The kinds of reminder, as the phone's own settings list them. */
export const CHANNELS = [
  { id: 'calls', name: 'When a prayer begins', description: 'Says that its time has come', headsUp: true },
  { id: 'prayers', name: 'Prayers', description: 'Asks once after each prayer, with buttons to answer', headsUp: true },
  { id: 'evening', name: 'Your evening and habits', description: 'What is left of your routine', headsUp: true },
  { id: 'own', name: 'Your lists', description: 'Things in your lists, at the times you chose', headsUp: true },
  { id: 'nudges', name: 'Gentle second asking', description: 'Once, after you press Not yet', headsUp: false },
] as const;
export type ChannelId = (typeof CHANNELS)[number]['id'];

export const BUTTON = {
  prayed: 'Prayed',
  jumuah: 'Jumu’ah',
  dhuhr: 'Dhuhr',
  notYet: 'Not yet',
  done: 'Done',
  allDone: 'All done',
  notToday: 'Not today',
  open: 'Open',
  undo: 'Undo',
} as const;

/** `until`: when its time ends, or null where the app doesn't say (Isha). */
export const begins = (label: string, until: string | null) => ({ title: label, body: until ? `It’s time for ${label}, until ${until}.` : `It’s time for ${label}.` });
/** Each mosque has its own hour for Jumu'ah, so this names only what is certain. */
export const beginsFriday = { title: 'Friday prayer', body: 'It’s Friday, and Dhuhr has begun.' } as const;

export const askPrayer = (label: string) => ({ title: label, body: `Have you prayed ${label}?` });
export const askFriday = { title: 'Friday prayer', body: 'Have you prayed Jumu’ah or Dhuhr?' } as const;
export const askFajr = { title: 'Fajr', body: 'Did you pray Fajr this morning?' } as const;
export const askIshaLastNight = { title: 'Isha', body: 'Did you pray Isha last night?' } as const;
/** Asked once its time has gone, because quiet hours covered all of it. */
export const askAfter = (label: string) => ({ title: label, body: `Did you pray ${label}?` });

/** `until`: "17:58", or null where the app doesn't say when a time ends (Isha). */
export const stillTime = (label: string, until: string | null) => ({ title: label, body: until ? `There’s still time for ${label}, until ${until}.` : `There’s still time for ${label} tonight.` });

export const logged = (label: string) => `${label} logged`;

export const FROM_LISTS = 'From your lists';
/** "It's time for Vitamin D." Never how much of anything, or that it is late. */
export const fromLists = (names: readonly string[]) => `It’s time for ${listed(names)}.`;

export const EVENING = 'Your evening';

/** "Quran", "Quran and Walk", "Quran, Walk and 2 more". */
export function listed(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  if (names.length <= 3) return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;
}

/** "Quran, 1 page. Is it done?" and, with some of it done, "Quran, 5 of 10 minutes. Is the rest done?" */
export function askHabit({ item, credit }: DayItem): string {
  const size = progressWords(credit);
  const begun = credit.amount > 0;
  return `${item.name}${size ? `, ${size}` : ''}. ${begun ? 'Is the rest done?' : 'Is it done?'}`;
}

export const stillOpen = (names: readonly string[]) => `Still open today: ${listed(names)}.`;
export const FEW_OPEN = 'A few things are still open today.';

/** Everything they chose is done. One a day, in turn. */
export const ALL_DONE = ['Everything you chose for today is done. Alhamdulillah.', 'You kept all that you chose today. Alhamdulillah.', 'Today’s routine is complete. May it be accepted.'] as const;

/** For an evening with nothing to ask, or with someone who has been away. One a day, in turn. */
export const HOPE = [
  'The day isn’t over, and the way back is always open.',
  'However today went, you can turn back to Allah tonight.',
  'It’s never too late to begin again.',
  'One small good deed still counts tonight.',
  'You can start from exactly where you are.',
  'What are you thankful for today?',
  'You are always welcome back, whatever today held.',
] as const;

/** The last one, before the app goes quiet for someone who no longer answers. */
export const GOING_QUIET = 'We’ll be quiet now. Whenever you come back, it’s never too late.';
