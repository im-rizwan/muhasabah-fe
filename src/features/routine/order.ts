import type { FivePrayer, RoutineItem, RoutinePart, RoutineSpot } from '@/api/routine';

/**
 * The order of the day, the same one on the Routine page and on Today. The
 * five prayers stand still, and every habit stands after one of them (or
 * before Fajr): its spot. Within a spot habits keep the person's own order.
 *
 * Nobody has to say any of it: until someone puts their routine in order, a
 * habit has no spot, and stands where its part of the day is.
 */

export const SPOTS: readonly RoutineSpot[] = ['START', 'FAJR', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA'];
/** Where a thing for any time can stand by itself: between two prayers, never past Isha as if it were late. */
const BETWEEN: readonly RoutineSpot[] = ['FAJR', 'ZUHR', 'ASR', 'MAGHRIB'];
type RealPart = Exclude<RoutinePart, 'ANY'>;
const SPOT_OF: Record<RealPart, RoutineSpot> = { MORNING: 'FAJR', DAY: 'ZUHR', EVENING: 'MAGHRIB' };
export const PART_AT: Record<RoutineSpot, RealPart> = { START: 'MORNING', FAJR: 'MORNING', ZUHR: 'DAY', ASR: 'DAY', MAGHRIB: 'EVENING', ISHA: 'EVENING' };

export interface Placed {
  part: RoutinePart;
  spot?: RoutineSpot;
}

/**
 * Where it stands; null for a thing for any time that nobody has put anywhere.
 * A part of the day chosen since goes before a spot in another one, so an
 * evening thing never stands in the morning.
 */
export function spotOf({ part, spot }: Placed): RoutineSpot | null {
  if (part === 'ANY') return spot ?? null;
  return spot && PART_AT[spot] === part ? spot : SPOT_OF[part];
}

/** One for any time that was never put anywhere is listed before the evening's. */
const rankOf = (thing: Placed): number => {
  const spot = spotOf(thing);
  return spot ? SPOTS.indexOf(spot) : 3.5;
};
type Ordered = Placed & Pick<RoutineItem, 'sortOrder'>;
/** The day's order, then the person's own. */
export const byPlace = (a: Ordered, b: Ordered): number => rankOf(a) - rankOf(b) || a.sortOrder - b.sortOrder;
/** The same for things that are in their own order already. */
export const inDayOrder = <T extends Placed>(things: readonly T[]): T[] => [...things].sort((a, b) => rankOf(a) - rankOf(b));

const none = <T>(): Record<RoutineSpot, T[]> => ({ START: [], FAJR: [], ZUHR: [], ASR: [], MAGHRIB: [], ISHA: [] });

/**
 * Each at its spot. What can be done at any time and has none is shared out
 * between the prayers in its own order, to where there is room, so the five
 * never crowd together at one end.
 */
export function shareOut<T extends Placed>(things: readonly T[]): Record<RoutineSpot, T[]> {
  const at = none<T>();
  const loose: T[] = [];
  for (const t of things) {
    const spot = spotOf(t);
    if (spot) at[spot].push(t);
    else loose.push(t);
  }
  // As even as the rest allows: fill each gap up to the same number, the later things to the later gaps
  const room = new Map<RoutineSpot, number>(BETWEEN.map((s) => [s, 0]));
  for (let left = loose.length; left > 0; left -= 1) {
    const least = [...BETWEEN].sort((a, b) => at[a].length + room.get(a)! - (at[b].length + room.get(b)!))[0]!;
    room.set(least, room.get(least)! + 1);
  }
  let from = 0;
  for (const spot of BETWEEN) {
    at[spot].push(...loose.slice(from, from + room.get(spot)!));
    from += room.get(spot)!;
  }
  return at;
}

// ── The day as one row of things ──────────────────────────────────────────────

/** A day from top to bottom: habits by their id, and the five prayers by their names. */
export type Sequence = readonly string[];

const FIVE: readonly string[] = SPOTS.slice(1);
export const isPrayer = (key: string): key is FivePrayer => FIVE.includes(key);

export function sequenceOf(items: readonly (Ordered & { id: string })[]): string[] {
  const at = shareOut([...items].sort(byPlace));
  return SPOTS.flatMap((s) => [...(s === 'START' ? [] : [s]), ...at[s].map((i) => i.id)]);
}

/** Where each habit of it stands. */
export function spotsIn(sequence: Sequence): Map<string, RoutineSpot> {
  const spots = new Map<string, RoutineSpot>();
  let spot: RoutineSpot = 'START';
  for (const key of sequence) {
    if (isPrayer(key)) spot = key;
    else spots.set(key, spot);
  }
  return spots;
}

/** One place up or down: past the habit beside it, or past the prayer. The same row when it is at the end already. */
export function step(sequence: Sequence, id: string, way: -1 | 1): Sequence {
  const at = sequence.indexOf(id);
  const to = at + way;
  if (at < 0 || to < 0 || to >= sequence.length) return sequence;
  const next = [...sequence];
  [next[at], next[to]] = [next[to]!, next[at]!];
  return next;
}

export interface Arrangement {
  /** Every habit that isn't taken out, in order. */
  ids: string[];
  /** Where the ones that were shown stand. */
  spots: Record<string, RoutineSpot>;
}

/**
 * What is saved of a row someone put in order. `all` holds the ones that
 * weren't in it too (paused, left out by the version that is on): each stays
 * behind the one it stood behind, and is there again when it comes back.
 */
export function arrangementOf(sequence: Sequence, all: readonly (Ordered & { id: string })[]): Arrangement {
  const shown = spotsIn(sequence);
  const at = none<string>();
  for (const [id, spot] of shown) at[spot].push(id);
  const late: string[] = [];
  const before = [...all].sort(byPlace);
  before.forEach((item, n) => {
    if (shown.has(item.id)) return;
    const spot = spotOf(item);
    if (!spot) return void late.push(item.id);
    const behind = before.slice(0, n).reverse().find((x) => at[spot].includes(x.id));
    at[spot].splice(behind ? at[spot].indexOf(behind.id) + 1 : 0, 0, item.id);
  });
  return { ids: [...SPOTS.flatMap((s) => at[s]), ...late], spots: Object.fromEntries(shown) };
}

/** Behind everything that has been given a place: where one for any time that nobody has put anywhere stands in its gap. */
const BEHIND = 10_000;

/**
 * Something put elsewhere on Today's bar, and wanted there every day. `bar` is
 * the bar before it was moved today and `now` after: the others stay where
 * they are seen to be, and one that isn't for today keeps its own place.
 */
export function keptFromBar(items: readonly (Ordered & { id: string })[], bar: Sequence, now: Sequence, id: string): { sequence: string[]; before: string[]; spot: RoutineSpot } | null {
  const seen = spotsIn(bar);
  const spot = spotsIn(now).get(id);
  if (!spot || !items.some((i) => i.id === id)) return null;
  const before = sequenceOf(items.map((i) => (spotOf(i) || !seen.has(i.id) ? i : { ...i, spot: seen.get(i.id)!, sortOrder: i.sortOrder + BEHIND })));
  const others = before.filter((k) => k !== id);
  const spots = spotsIn(others);
  // Behind the nearest one before it that stands there every day too; else right after the prayer
  let behind = -1;
  for (let k = now.indexOf(id) - 1; k >= 0 && behind < 0; k -= 1) if (isPrayer(now[k]!) || spots.get(now[k]!) === spot) behind = others.indexOf(now[k]!);
  others.splice(behind + 1, 0, id);
  return { sequence: others, before, spot };
}

/** Where a new one goes in a routine that has been put in order: behind the others of its part, or for any time where there is most room. Nothing to say in one that hasn't. */
export function spotForNew(part: RoutinePart, items: readonly RoutineItem[]): RoutineSpot | undefined {
  const there = items.filter((i) => !i.archivedAt && i.kind !== 'PRAYERS');
  if (!there.some((i) => i.spot)) return undefined;
  if (part !== 'ANY') return SPOT_OF[part];
  const at = shareOut(there);
  return [...BETWEEN].sort((a, b) => at[a].length - at[b].length)[0]!;
}
