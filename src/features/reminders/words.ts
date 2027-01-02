import type { DayItem } from '@/features/routine/logic';
import { amountWords, progressWords } from '@/features/routine/logic';
import { isToAvoid } from './fit';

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
  { id: 'nudges', name: 'Asking again', description: 'While a question is open, and before a prayer’s time ends', headsUp: false },
  { id: 'company', name: 'Through the day', description: 'Before a prayer, good morning, good night and what could come next', headsUp: false },
] as const;
export type ChannelId = (typeof CHANNELS)[number]['id'];

export const BUTTON = {
  prayed: 'Prayed',
  onTime: 'On time',
  later: 'Prayed later',
  madeUp: 'Made up',
  jumuah: 'Jumu’ah',
  dhuhr: 'Dhuhr',
  notYet: 'Not yet',
  done: 'Done',
  allDone: 'All done',
  notToday: 'Not today',
  inAnHour: 'In an hour',
  enough: 'Enough today',
  notThisOne: 'Not this one',
  notThisTime: 'Not this time',
  keptTo: 'I kept to it',
  allFive: 'All five',
  allOfThem: 'All of them',
  theRest: 'The rest too',
  oneByOne: 'One by one',
  askLater: 'Ask later',
  keep: 'Same tomorrow',
  keepThem: 'Keep them',
  fewerTomorrow: 'Fewer tomorrow',
  fewer: 'Fewer',
  open: 'Open',
  undo: 'Undo',
} as const;

/** `until`: when its time ends, or null where the app doesn't say (Isha). */
export const begins = (label: string, until: string | null) => ({ title: label, body: until ? `It’s time for ${label}, until ${until}.` : `It’s time for ${label}.` });
/** Each mosque has its own hour for Jumu'ah, so this names only what is certain. */
export const beginsFriday = { title: 'Friday prayer', body: 'It’s Friday, and Dhuhr has begun.' } as const;

/** Its hour, not "in ten minutes": a phone at rest may bring this late. */
export const beginsAt = (label: string, at: string) => ({ title: label, body: `${label} begins at ${at}. A good time for wudu.` });

export const askPrayer = (label: string) => ({ title: label, body: `Have you prayed ${label}?` });
export const askFriday = { title: 'Friday prayer', body: 'Have you prayed Jumu’ah or Dhuhr?' } as const;
export const askFajr = { title: 'Fajr', body: 'Did you pray Fajr this morning?' } as const;
export const askIshaLastNight = { title: 'Isha', body: 'Did you pray Isha last night?' } as const;
/** Asked once its time has gone, because quiet hours covered all of it. */
export const askAfter = (label: string) => ({ title: label, body: `Did you pray ${label}?` });

/** `until`: "17:58", or null where the app doesn't say when a time ends (Isha). */
export const stillTime = (label: string, until: string | null) => ({ title: label, body: until ? `There’s still time for ${label}, until ${until}.` : `There’s still time for ${label} tonight.` });

/** Once more, for a question nobody has answered. */
export const askAgain = (label: string, until: string | null) => ({ title: label, body: until ? `${label} can be prayed until ${until}. Have you prayed?` : `${label} can still be prayed tonight. Have you prayed?` });

export const logged = (label: string) => `${label} logged`;

export const askWhere = 'Where did you pray?';
const AT: Record<string, string> = { Home: 'at home', Masjid: 'at the masjid', Work: 'at work' };
/** "Asr logged, at the masjid" */
export const prayedAt = (label: string, place: { name: string; isDefault?: boolean }) => `${logged(label)}, ${(place.isDefault !== false && AT[place.name]) || `at ${place.name}`}`;

/** One question for the whole day. */
export const WHOLE = { title: 'Your prayers', said: 'All logged' } as const;
export const askAll = (five: boolean) => (five ? 'Did you pray all five today?' : 'Did you pray each of today’s prayers so far?');
export const askRest = 'Some of today is logged. Did you pray the rest?';
export const askEach = (label: string) => ({ title: label, body: `Did you pray ${label} today?` });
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

/** Something they stay away from. */
export const toAvoid = ({ item, credit }: DayItem): boolean => isToAvoid({ name: item.name, unit: credit.span.unit, target: credit.target });
export const askKept = (names: readonly string[]) => `${listed(names)}. Did you keep to ${names.length === 1 ? 'it' : 'them'} today?`;

/** "Quran, 1 page. Is it done?" and, with some of it done, "Quran, 5 of 10 minutes. Is the rest done?" */
export function askHabit(habit: DayItem): string {
  const { item, credit } = habit;
  if (toAvoid(habit)) return askKept([item.name]);
  const size = progressWords(credit);
  const begun = credit.amount > 0;
  return `${item.name}${size ? `, ${size}` : ''}. ${begun ? 'Is the rest done?' : 'Is it done?'}`;
}

const named = ({ item, credit }: DayItem) => {
  const size = progressWords(credit);
  return `${item.name}${size ? `, ${size}` : ''}`;
};
/** These stand under the habit's own name, so they give only its size. */
const sized = ({ credit }: DayItem, words: string) => {
  const size = progressWords(credit);
  return size ? `${size[0]!.toUpperCase()}${size.slice(1)}. ${words}` : words;
};
/** During the day, for something from the routine. In turn. */
export const NOW: readonly ((habit: DayItem) => string)[] = [(h) => sized(h, 'Is now a good time?'), (h) => sized(h, 'Is there a moment for it?'), (h) => sized(h, 'Could it fit in now?')];
/**
 * Through the day, for an amount: how far they are, and never how far behind.
 * `nth` of `of`: the first is a beginning, and the last leaves it at that.
 */
export function askSome({ credit }: DayItem, nth: number, of: number): string {
  if (!credit.amount) return `${amountWords(credit.span, credit.target)} today. ${nth === 0 ? 'A good time to begin?' : 'A good time for some of it?'}`;
  return `${progressWords(credit)} so far. ${nth === of - 1 ? 'Some more before the day ends?' : 'A good time for some more?'}`;
}
/** At one of several times: its share, and how far they are. */
export const askShare = ({ credit }: DayItem, share: number) => `Time for ${amountWords(credit.span, share)}.${credit.amount ? ` ${capital(progressWords(credit)!)} so far.` : ''}`;
export const someLogged = ({ credit }: DayItem, n: number) => `${amountWords(credit.span, n)} logged`;
const capital = (words: string) => `${words[0]!.toUpperCase()}${words.slice(1)}`;

/** The evening before a fast they chose. */
export const fastTomorrow = (fajr: string | null) => `Tomorrow is a day you chose to fast.${fajr ? ` Fajr begins at ${fajr}.` : ''} A good evening to plan suhoor.`;
export const WIND_DOWN = 'Time to wind down for the night.';

export const askLaterToday = (habit: DayItem) => sized(habit, 'Did it fit in, or is later better?');
/** Between two prayers. */
export const room = (habit: DayItem, prayer: string, at: string) => sized(habit, `There’s room for it before ${prayer} at ${at}.`);
/** After an answer, what could come next. */
export const nextUp = (habit: DayItem) => `Next, if you like: ${named(habit)}.`;
export const smallTonight = (habits: readonly DayItem[]) => (habits.length === 1 ? `${named(habits[0]!)}. Even a little counts tonight.` : `${listed(habits.map((h) => h.item.name))}. Even a little counts tonight.`);

export const GREETING = 'Good morning';
export const greet = (names: readonly string[]) => (names.length ? `Today has room for ${listed(names)}.` : 'May today be a good one.');
export const GOOD_NIGHT = 'Good night';
export const goodNight = (fajr: string | null) => (fajr ? `Tomorrow begins with Fajr at ${fajr}.` : 'Sleep well. Tomorrow is a new day.');
/** Someone chose many and has answered none for a while. */
export const askHowMany = { title: APP_NAME, body: 'Is this still the right number of reminders?' } as const;

/** `kept`: what they stay away from isn't open or done, so it is asked by itself. */
export const stillOpen = (names: readonly string[], kept: readonly string[] = []) => [names.length ? `Still open today: ${listed(names)}.` : null, kept.length ? askKept(kept) : null].filter(Boolean).join(' ');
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
