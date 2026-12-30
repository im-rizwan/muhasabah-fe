import type { SlidePiece } from '@/components/ui/day-slide';
import type { ByHand } from './by-hand';
import type { RoutinePart } from '@/api/routine';
import { progressWords, type DayItem } from '@/features/routine/logic';
import { isDue, type DueRow } from '@/features/own/logic';
import { shiftDay, type Day } from '@/features/shared/dates';
import type { DayPrayer, LoggedStatus, RowWords, Slot } from './prayers';

/**
 * The day as DaySlide draws it: the five prayers, what the routine asks today,
 * today's tasks and whatever else is for today, each a piece, in the order the
 * day goes. Only what the person chose, and the prayers.
 */
export interface DayPiece extends SlidePiece {
  /** What its button does; the same as its circle in the lists. */
  onPress: () => void;
  /** What a tap on it opens; the same as its words in the lists. */
  onOpen: () => void;
  /** Puts it at one of its stops, and gives back what takes that back. Null for a prayer: it is logged as its circle does it. */
  to: ByHand['to'] | null;
  /** Of a prayer whose time has come and that isn't logged: logs it with the answer that was given, and gives back what takes that back. Called by the question a sweep asks (useSwept), and by nothing else. */
  answer: ((status: LoggedStatus) => (() => void) | null) | null;
  /** The day a prayer belongs to is part of what it is: last night's Isha isn't tonight's. */
  on: Day | null;
}

/** Something that isn't a prayer: a thing of the routine, a task, a thing of their own lists. */
export interface DayThing {
  id: string;
  name: string;
  /** The part of the day it belongs to; ANY when it has none. */
  part: RoutinePart;
  /** 0 to 1. */
  amount: number;
  done: boolean;
  /** "2 of 4 pages"; null for one that is only done or not. */
  words: string | null;
  /** What a press does, where it isn't ticking it or taking it back. */
  action?: string;
  onPress: () => void;
  /** Opens it, as its row in its list does. */
  onOpen: () => void;
  /** What a hand can do on its piece; null for one that asks for more than a hand can say. */
  hand: ByHand | null;
}

export interface PiecesInput {
  /** Which day it is. */
  day: Day;
  /** The day's five; none on an excused day. */
  prayers: readonly DayPrayer[];
  /** rowWords of the five: which one's time it is. */
  words: readonly RowWords[];
  onPrayer: (index: number) => void;
  /** Opens one: when and where it was prayed, or that it wasn't. */
  onOpenPrayer: (index: number) => void;
  /** Logs one that is still open, as it was answered. */
  onAnswer: (index: number, status: LoggedStatus) => (() => void) | null;
  /** Last night's Isha, while it can still be prayed. */
  lastNight?: { prayer: DayPrayer; onMark: () => void; onRowPress: () => void; answer: (status: LoggedStatus) => (() => void) | null } | null;
  /** In the order their lists have them. */
  things: readonly DayThing[];
}

const DONE_WORDS = { prayed: 'Prayed', later: 'Prayed later', madeUp: 'Made up' } as const;
const WHEN_READY = 'When you’re ready';
const NOT_YET = 'Not logged yet';

const optionsFor = (name: string) => `Options for ${name}`;

function prayerPiece(p: DayPrayer, due: boolean, id: string, on: Day, onPress: () => void, onOpen: () => void, answer: DayPiece['answer']): DayPiece {
  // A pull logs it as prayed, or takes that back. A sweep never does: it only picks up one that is open, to ask how it was prayed
  const pull = [{ part: 0, words: NOT_YET }, { part: 1, words: DONE_WORDS.prayed }];
  const piece = { id, name: p.label, prayer: true, amount: 0, options: optionsFor(p.label), onPress, onOpen, to: null, answer: null, on, stops: pull, at: 0, paints: false, moves: false };
  switch (p.status) {
    case 'prayed':
    case 'later':
    case 'madeUp':
      return { ...piece, state: 'done', amount: 1, at: 1, words: DONE_WORDS[p.status], action: `Take back ${p.label}` };
    // Not prayed: nothing to tick, but a way on, in its own sheet
    case 'missed':
      return { ...piece, state: 'missed', stops: [], words: 'Can still be made up', action: `Open ${p.label}` };
    case 'upcoming':
      return { ...piece, state: 'later', stops: [], words: p.time ? `Begins at ${p.time}` : 'Not yet', action: null, options: null };
    default:
      return { ...piece, answer, paints: true, state: due ? 'due' : 'open', words: due ? `Now · ${NOT_YET}` : NOT_YET, action: `Log ${p.label} as prayed` };
  }
}

const thingPiece = (t: DayThing): DayPiece => ({
  id: t.id,
  name: t.name,
  prayer: false,
  // A part of it shows as a part filled; only the whole of it fills the piece
  amount: t.done ? 1 : Math.max(0, Math.min(0.94, t.amount)),
  state: t.done ? 'done' : 'open',
  words: t.words ?? (t.done ? 'Done' : WHEN_READY),
  action: t.action ?? (t.done ? `Take back ${t.name}` : `${t.name} is done`),
  options: optionsFor(t.name),
  onPress: t.onPress,
  onOpen: t.onOpen,
  stops: t.hand?.stops ?? [],
  at: t.hand?.at ?? 0,
  to: t.hand?.to ?? null,
  answer: null,
  on: null,
  paints: !!t.hand && !t.done,
  // For today: tomorrow it stands where its part of the day is
  moves: !t.done,
});

/** After which prayer the things of a part of the day stand. */
const AFTER: Record<Exclude<RoutinePart, 'ANY'>, Slot> = { MORNING: 'FAJR', DAY: 'ZUHR', EVENING: 'MAGHRIB' };
/** Where a thing for any time can stand: between two prayers, never past Isha as if it were late. */
const BETWEEN: readonly Slot[] = ['FAJR', 'ZUHR', 'ASR', 'MAGHRIB'];

/**
 * The prayers are the day's landmarks: a morning thing stands after Fajr, a
 * daytime one after Dhuhr, an evening one after Maghrib. What can be done at
 * any time is shared out between them in its own order, to where there is room,
 * so the five never crowd together at one end.
 */
export function dayPieces({ day, onAnswer, prayers, words, onPrayer, onOpenPrayer, lastNight, things }: PiecesInput): DayPiece[] {
  const night = lastNight ? [{ ...prayerPiece(lastNight.prayer, true, 'last-night', shiftDay(day, -1), lastNight.onMark, lastNight.onRowPress, lastNight.answer), name: 'Isha, last night', short: 'Isha' }] : [];
  for (const n of night) if (n.state === 'due') n.words = NOT_YET;
  const inPart = (part: RoutinePart) => things.filter((t) => t.part === part);
  const loose = inPart('ANY');
  if (!prayers.length) return [...night, ...[...inPart('MORNING'), ...inPart('DAY'), ...loose, ...inPart('EVENING')].map(thingPiece)];

  const after: Record<Slot, DayThing[]> = { FAJR: [], ZUHR: [], ASR: [], MAGHRIB: [], ISHA: [] };
  for (const part of ['MORNING', 'DAY', 'EVENING'] as const) after[AFTER[part]].push(...inPart(part));
  // As even as the parts allow: fill each gap up to the same number, the later things to the later gaps
  let left = loose.length;
  const room = new Map<Slot, number>(BETWEEN.map((s) => [s, 0]));
  while (left > 0) {
    const least = [...BETWEEN].sort((a, b) => after[a].length + room.get(a)! - (after[b].length + room.get(b)!))[0]!;
    room.set(least, room.get(least)! + 1);
    left -= 1;
  }
  let from = 0;
  for (const slot of BETWEEN) {
    after[slot].push(...loose.slice(from, from + room.get(slot)!));
    from += room.get(slot)!;
  }
  return [...night, ...prayers.flatMap((p, i) => [prayerPiece(p, !!words[i]?.due, p.slot, day, () => onPrayer(i), () => onOpenPrayer(i), (status) => onAnswer(i, status)), ...after[p.slot].map(thingPiece)])];
}

/** What the routine asks today; what the week has enough of isn't waited for (the routine's own "3 of 5 done" counts the same). */
export const routineThings = (rows: readonly DayItem[], resolve: (id: string) => string, toggle: (row: DayItem) => void, open: (row: DayItem) => void, byHand: (row: DayItem) => ByHand): DayThing[] =>
  rows
    .filter((r) => r.credit.planned)
    .map((r) => ({ id: resolve(r.item.id), name: r.item.name, part: r.item.part, amount: r.credit.amount / r.credit.target, done: r.credit.kept, words: progressWords(r.credit), onPress: () => toggle(r), onOpen: () => open(r), hand: byHand(r) }));

/** What their own lists have for today. One that was logged without being for today isn't a piece: nothing waited for it. */
export const ownThings = (rows: readonly DueRow[], day: Day, resolve: (id: string) => string, toggle: (row: DueRow) => void, open: (row: DueRow) => void, byHand: (row: DueRow) => ByHand | null): DayThing[] =>
  rows
    .filter((r) => !r.list.archivedAt && isDue(r.item, day))
    .map((r) => {
      const { id, name, kind, perDay } = r.item;
      const times = r.logged.length;
      const done = times >= perDay;
      // What a press does there (useOwnSheets, toggle): only one that is ticked is ticked here too, and several of a day are taken back in its sheet
      const opens = kind !== 'DONE' ? (done ? `Open ${name}` : `Log ${name}`) : times > 1 && done ? `Open ${name}` : undefined;
      return { id: resolve(id), name, part: 'ANY', amount: Math.min(times, perDay) / perDay, done, words: perDay > 1 ? `${Math.min(times, perDay)} of ${perDay}` : null, ...(opens && { action: opens }), onPress: () => toggle(r), onOpen: () => open(r), hand: byHand(r) };
    });

export interface DayCount {
  /** Rolls when it changes; null when there is nothing to count. */
  number: number | null;
  words: string;
}

/**
 * How the day stands, in a word or two: "7 left". On the evening of a day that
 * went another way it says what was done and never sums up what wasn't. A
 * prayer that is said to be not prayed isn't counted as left: it can be made up
 * whenever they're ready.
 */
export function dayCount(pieces: readonly DayPiece[], evening: boolean): DayCount {
  const done = pieces.filter((p) => p.state === 'done').length;
  if (done === pieces.length) return { number: null, words: 'All done' };
  const left = pieces.filter((p) => p.state !== 'done' && p.state !== 'missed').length;
  if (!left || (evening && done * 2 < pieces.length)) return done ? { number: done, words: 'done today' } : { number: null, words: '' };
  return { number: left, words: 'left' };
}

/** The words of a whole day. */
export const WHOLE_DAY = { title: 'Everything for today is done', words: 'May Allah accept it' } as const;

/** Until then an empty day is a new one; from here on it's a day that went another way. */
const EVENING_FROM = 19;
export const isEvening = (now: Date): boolean => now.getHours() >= EVENING_FROM;
