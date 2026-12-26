import type { OwnEntry, OwnItem, OwnKind, OwnList } from '@/api/own';
import type { DaySummary } from '@/api/tracking-summary';
import type { IconName } from '@/components/ui/Icon';
import { displayTime } from '@/features/prayer-times/time';
import { EVERY_DAY, everyWords, nextOn, whenWords, type When } from '@/features/routine/logic';
import { shortDay } from '@/features/routine/words';
import { toDay, type Day } from '@/features/shared/dates';
import { fallsOn } from '@/ledger/falls';
import { plainDigits } from '@/utils/digits';

/** The API's limits. */
export const LIST_NAME_MAX = 40;
export const ITEM_NAME_MAX = 80;
export const WORD_MAX = 24;
export const PER_DAY_MAX = 6;

// ── What is kept of a thing ──────────────────────────────────────────────────

export const KINDS: readonly { value: OwnKind; label: string; description: string }[] = [
  { value: 'DONE', label: 'That it was done', description: 'One tap' },
  { value: 'COUNT', label: 'How many', description: '3 glasses, 20 pages' },
  { value: 'AMOUNT', label: 'A measurement', description: '72.4 kg, 120/80' },
  { value: 'TIME', label: 'What time', description: 'Woke at 5:10 AM' },
  { value: 'NOTE', label: 'A few words', description: 'A line about it' },
];
export const kindOf = (kind: OwnKind) => KINDS.find((k) => k.value === kind)!;

const DECIMALS = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });
export const num = (n: number): string => DECIMALS.format(n);
/** "3 glasses", "1 glass" when the word is a plain plural, "120/80 mmHg". */
export function numberWords(item: Pick<OwnItem, 'word' | 'kind'>, n: number, m?: number | null): string {
  const of = m === null || m === undefined ? num(n) : `${num(n)}/${num(m)}`;
  if (!item.word) return item.kind === 'COUNT' ? `${of} ${n === 1 ? 'time' : 'times'}` : of;
  return `${of} ${n === 1 && item.kind === 'COUNT' ? singular(item.word) : item.word}`;
}
const singular = (word: string) => (/(ss|us|is)$/i.test(word) ? word : /(ses|xes|ches|shes)$/i.test(word) ? word.slice(0, -2) : word.replace(/s$/i, ''));

/** What an entry says: "72.4 kg", "5:10", "Done at 8:10", its words. */
export function entryWords(item: Pick<OwnItem, 'kind' | 'word'>, e: Pick<OwnEntry, 'n' | 'm' | 't' | 'notes'>): string {
  if (item.kind === 'COUNT' || item.kind === 'AMOUNT') return numberWords(item, e.n ?? 0, e.m);
  if (item.kind === 'TIME') return displayTime(e.t);
  if (item.kind === 'NOTE') return e.notes ?? '';
  return e.t ? `Done at ${displayTime(e.t)}` : 'Done';
}

// ── When it is for ───────────────────────────────────────────────────────────

/** Its days as the routine words them; null: whenever it happens. */
export const whenOf = (item: Pick<OwnItem, 'when'>): When | null => item.when;
export const isDue = (item: Pick<OwnItem, 'when' | 'archivedAt'>, day: Day): boolean => !item.archivedAt && !!item.when && fallsOn(item.when, day);
/** "Every day, twice", "Every 3 days", "Mondays". */
export function daysWords({ when, perDay }: Pick<OwnItem, 'when' | 'perDay'>): string {
  if (!when) return 'Whenever it happens';
  const often = perDay === 1 ? '' : perDay === 2 ? ', twice' : `, ${perDay} times`;
  return `${when.every ? everyWords(when.every.days) : whenWords(when)}${often}`;
}

export const entriesOf = (summary: Pick<DaySummary, 'own'> | undefined, itemId: string): OwnEntry[] => (summary?.own ?? []).filter((e) => e.itemId === itemId);

/** A thing's line in its list: what was logged today, else the last time, else its days. */
export function itemWords(item: OwnItem, day: Day, logged: readonly OwnEntry[], today: Day = day): string {
  const due = isDue(item, day);
  const now = day === today;
  if (due && item.perDay > 1) return [`${Math.min(logged.length, item.perDay)} of ${item.perDay}${now ? ' today' : ''}`, logged.length ? entryWords(item, logged[logged.length - 1]!) : null].filter(Boolean).join(' · ');
  if (logged.length) return logged.length > 1 ? `${logged.length} times${now ? ' today' : ''} · ${entryWords(item, logged[logged.length - 1]!)}` : `${now ? 'Today · ' : ''}${entryWords(item, logged[0]!)}`;
  if (item.when) return [daysWords(item), due ? null : nextOn(item.when, today)].filter(Boolean).join(' · ');
  if (!item.last) return kindOf(item.kind).label;
  const words = item.kind === 'DONE' ? 'Last time' : entryWords(item, item.last);
  return `${words} · ${shortDay(item.last.date, today)}`;
}

export const activeLists = (lists: readonly OwnList[] | undefined): OwnList[] => (lists ?? []).filter((l) => !l.archivedAt);
export const activeItems = (list: OwnList): OwnItem[] => list.items.filter((i) => !i.archivedAt);

export interface DueRow {
  list: OwnList;
  item: OwnItem;
  logged: OwnEntry[];
}
/** What the lists have for a day: the things that are for that day, then what else was logged on it. Nothing says what wasn't. */
export function rowsOn(lists: readonly OwnList[] | undefined, day: Day, summary: Pick<DaySummary, 'own'> | undefined, dueToo = true): DueRow[] {
  const rows = (lists ?? []).flatMap((list) => list.items.map((item) => ({ list, item, logged: entriesOf(summary, item.id), due: dueToo && !list.archivedAt && isDue(item, day) && toDay(new Date(item.createdAt)) <= day })));
  return [...rows.filter((r) => r.due), ...rows.filter((r) => !r.due && r.logged.length)];
}

// ── Where a list shows ───────────────────────────────────────────────────────

/** The parts of the app a list can also stand in, by the id of their section. */
export const PLACES: readonly { id: string; label: string; icon: IconName }[] = [
  { id: 'health', label: 'Health', icon: 'health' },
  { id: 'study', label: 'Study', icon: 'learn' },
  { id: 'skills', label: 'Skills', icon: 'edit' },
  { id: 'salah', label: 'Salah', icon: 'salah' },
  { id: 'quran', label: 'Quran', icon: 'quran' },
  { id: 'dhikr', label: 'Dhikr', icon: 'dhikr' },
  { id: 'fasting', label: 'Fasts', icon: 'fasting' },
  { id: 'giving', label: 'Giving', icon: 'charity' },
];
export const placeLabel = (place: string | null): string | null => PLACES.find((p) => p.id === place)?.label ?? null;

export const ICONS: readonly IconName[] = ['tasks', 'health', 'fitness', 'sleep', 'family', 'learn', 'journal', 'quran', 'dhikr', 'moon', 'charity', 'intention', 'today', 'clock', 'globe', 'phone'];
const ICON_NAMES: Partial<Record<IconName, string>> = { tasks: 'A list', health: 'A heart', fitness: 'Movement', sleep: 'Sleep', family: 'Family', learn: 'Learning', journal: 'A notebook', quran: 'A book', dhikr: 'Beads', moon: 'A moon', charity: 'Giving', intention: 'An intention', today: 'A sun', clock: 'A clock', globe: 'The world', phone: 'A phone' };
export const iconLabel = (icon: IconName): string => ICON_NAMES[icon] ?? icon;
/** An icon this version doesn't have is drawn as a list. */
export const iconOf = (list: Pick<OwnList, 'icon'>): IconName => ((ICONS as readonly string[]).includes(list.icon) ? (list.icon as IconName) : 'tasks');

// ── What to begin with ───────────────────────────────────────────────────────

/** A thing as its sheet holds it, being added or changed. */
export interface ItemDraft {
  /** null: being added. */
  id: string | null;
  name: string;
  kind: OwnKind;
  word: string;
  pair: boolean;
  when: When | null;
  perDay: number;
}
export const NEW_ITEM: ItemDraft = { id: null, name: '', kind: 'DONE', word: '', pair: false, when: null, perDay: 1 };
const daily: When = { days: [...EVERY_DAY] };
const thing = (name: string, more: Partial<ItemDraft> = {}): ItemDraft => ({ ...NEW_ITEM, name, ...more });

export interface Starting {
  id: string;
  title: string;
  hint: string;
  icon: IconName;
  place: string | null;
  /** Offered with it, each to keep or leave. */
  items: readonly ItemDraft[];
  /** What the first thing in it is likely to be, when nothing is offered. */
  next?: Partial<ItemDraft>;
  /** An example of a name in it. */
  example: string;
}
/** Shapes to begin with. Not one names a medicine, says how much of anything is right, or asks for more than it shows. */
export const STARTING: readonly Starting[] = [
  { id: 'medicines', title: 'Medicines', hint: 'Tick each when you’ve taken it', icon: 'health', place: 'health', items: [], next: { when: daily }, example: 'Morning tablet' },
  {
    id: 'measurements', title: 'Measurements', hint: 'Weight, blood pressure, any number', icon: 'health', place: 'health', example: 'Weight',
    items: [thing('Weight', { kind: 'AMOUNT', word: 'kg' }), thing('Blood pressure', { kind: 'AMOUNT', word: 'mmHg', pair: true }), thing('Blood sugar', { kind: 'AMOUNT' }), thing('Waist', { kind: 'AMOUNT', word: 'cm' })],
    next: { kind: 'AMOUNT' },
  },
  {
    id: 'feeling', title: 'How I feel', hint: 'A symptom, your energy, a line about the day', icon: 'journal', place: 'health', example: 'Headache',
    items: [thing('Headache'), thing('Energy', { kind: 'AMOUNT', word: 'of 5' }), thing('A line about today', { kind: 'NOTE' })],
  },
  { id: 'duas', title: 'Du’as I’m making', hint: 'What you’re asking for, and when you asked', icon: 'dhikr', place: 'dhikr', items: [], example: 'For my parents' },
  { id: 'revision', title: 'Surahs I’m revising', hint: 'Which ones, and when you last did', icon: 'quran', place: 'quran', items: [], example: 'Al-Mulk' },
  { id: 'books', title: 'Books I’m reading', hint: 'How many pages, whenever you read', icon: 'learn', place: 'study', items: [], next: { kind: 'COUNT', word: 'pages' }, example: 'Riyad as-Salihin' },
  {
    id: 'home', title: 'Home and family', hint: 'Calls, visits, the plants', icon: 'family', place: null, example: 'Visit my aunt',
    items: [thing('Call my parents', { when: { days: [5] } }), thing('Water the plants', { when: { days: [...EVERY_DAY], every: { days: 3, from: '' } } })],
  },
];
export const EMPTY: Starting = { id: 'empty', title: '', hint: '', icon: 'tasks', place: null, items: [], example: 'Anything you like' };

/** Those that belong to a part of the app first, when a list is made from there. */
export const startingFor = (place: string | null): Starting[] => [...STARTING].sort((a, b) => Number(b.place === place && place !== null) - Number(a.place === place && place !== null));

export const cleanName = (name: string): string => name.trim().replace(/\s+/g, ' ');

export function draftOf(item: OwnItem): ItemDraft {
  return { id: item.id, name: item.name, kind: item.kind, word: item.word ?? '', pair: item.pair, when: item.when, perDay: item.perDay };
}

export function draftProblem(d: ItemDraft): { field: 'name' | 'word' | 'when'; message: string } | null {
  if (!cleanName(d.name)) return { field: 'name', message: 'Give it a name' };
  if (cleanName(d.word).length > WORD_MAX) return { field: 'word', message: `Keep it to ${WORD_MAX} characters` };
  if (d.when?.month && !d.when.month.on.length) return { field: 'when', message: 'Choose at least one date' };
  if (d.when && !d.when.every && !d.when.month && !d.when.days.length) return { field: 'when', message: 'Choose at least one day' };
  return null;
}

/** A number as someone types it: "72,4" and "72.4" are the same. */
export function parseNumber(text: string): number | null {
  const plain = plainDigits(text).trim().replace(/\s/g, '').replace(',', '.');
  if (!/^-?\d{1,7}(\.\d+)?$/.test(plain)) return null;
  return Math.round(Number(plain) * 1000) / 1000;
}
