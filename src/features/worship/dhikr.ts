import { plainDigits } from '@/utils/digits';
import type { KeyValueStorage } from '@/services/kv-storage';
import { personalStorage } from '@/services/personal';
import { useAuthStore } from '@/store/auth';
import type { DhikrType } from '@/api/worship';
import { TAP } from '@/utils/pointer';

/** The counts to choose from beside the circle; any other can be typed. */
export const GOALS = [33, 100, 1000] as const;
export const DEFAULT_GOAL = 33;
/**
 * The most points that can still be told apart around the circle. A larger
 * number goes round in hundreds, so one tap is always one point, and a small
 * ring inside keeps the hundreds.
 */
export const MAX_POINTS = 100;
/** The API refuses more (422): note 72. */
export const MAX_DHIKR_COUNT = 100_000;
export const PRESETS = [33, 100, 1000] as const;

/** What the circle shows for a count on the way to a number. */
export interface Ring {
  /** Points around the circle: the number itself up to a hundred, else this round's (the last can be shorter: 13 of 313). */
  points: number;
  /** How many of them are lit. */
  lit: number;
  /** Rounds it takes to get there: 1 up to a hundred, 10 for a thousand. */
  rounds: number;
  /** Rounds that are full. */
  full: number;
  /** How far along the whole number is, 0 to 1. */
  share: number;
}

/** The way there begins again after the number: at 34 of 33 one point is lit. */
export function ringOf(count: number, goal: number): Ring {
  const rounds = Math.ceil(goal / MAX_POINTS);
  const at = count <= 0 ? 0 : ((count - 1) % goal) + 1;
  const before = at === 0 ? 0 : Math.ceil(at / MAX_POINTS) - 1;
  const points = Math.min(MAX_POINTS, goal - before * MAX_POINTS);
  const lit = at - before * MAX_POINTS;
  return { points, lit, rounds, full: before + (lit === points ? 1 : 0), share: at / goal };
}

/** Whether this count filled the circle: the number reached, or another hundred on the way to it. */
export function fillsRing(count: number, goal: number): boolean {
  const { points, lit } = ringOf(count, goal);
  return count > 0 && lit === points;
}

/** Points on a circle, starting at the top and going clockwise (DK-Counter). */
export function pointsAround(size: number, inset: number, points: number): { x: number; y: number }[] {
  const c = size / 2;
  const r = c - inset;
  return Array.from({ length: points }, (_, i) => {
    const a = (i / points) * 2 * Math.PI - Math.PI / 2;
    return { x: c + r * Math.cos(a), y: c + r * Math.sin(a) };
  });
}

const WORDS = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];

/**
 * The caption under the count: how to begin, then how far it goes ("of 100"),
 * and once that is reached the rounds in words ("One round of 33", "Three
 * rounds of 33").
 */
export function roundsCaption(count: number, goal: number): string {
  if (count <= 0) return `${TAP} the circle to count to ${countText(goal)}`;
  const rounds = Math.floor(count / goal);
  if (rounds < 1) return `of ${countText(goal)}`;
  const n = rounds < WORDS.length ? WORDS[rounds] : countText(rounds);
  return `${n} ${rounds === 1 ? 'round' : 'rounds'} of ${countText(goal)}`;
}

/** What a screen reader hears as the circle's value: "21 of 33", then "34 so far". */
export function countSpoken(count: number, goal: number): string {
  return count <= goal ? `${countText(count)} of ${countText(goal)}` : `${countText(count)} so far`;
}

/** Said when the circle fills: "One round of 33", or "200 of 1,000" on the way there. */
export function filledSpoken(count: number, goal: number): string {
  return count % goal === 0 || count > goal ? roundsCaption(count, goal) : countSpoken(count, goal);
}

/** "1,000" */
export function countText(n: number): string {
  return n.toLocaleString('en-GB');
}

/** "Save 21 Istighfar", or "Save" before counting. */
export function saveLabel(count: number, name: string | undefined): string {
  if (count <= 0 || !name) return 'Save';
  return `Save ${countText(count)} ${name}`;
}

/** Reads the "How many" field: digits only (commas and spaces allowed), or null. */
export function parseCount(text: string): number | null {
  const t = plainDigits(text).replace(/[,\s]/g, '');
  if (!/^\d+$/.test(t)) return null;
  return Number(t);
}

/** The words under "How many" when the count can't be saved; undefined when it can. */
export function countError(n: number | null): string | undefined {
  if (n === null || n < 1) return 'Count at least 1';
  if (n > MAX_DHIKR_COUNT) return `Up to ${countText(MAX_DHIKR_COUNT)} at a time`;
  return undefined;
}

/** Built-ins first in the API's order, then the person's own. Archived ones stay out of the chips. */
export function chipTypes(types: DhikrType[] | undefined): DhikrType[] {
  return (types ?? []).filter((t) => !t.archivedAt);
}

// ── The count left unsaved, kept on the device if the app closes ─────────────

export interface UnsavedCount {
  typeId: string | null;
  /**
   * The dhikr's name too: one added offline is kept under its local id, and
   * after a restart it may not be in the list yet, or be there under its server
   * id (review-m3b note 3).
   */
  typeName: string | null;
  count: number;
}

let storage: KeyValueStorage | null = null;
const KEY = 'dhikr.counter';

function store(): KeyValueStorage {
  storage ??= personalStorage('worship');
  return storage;
}

/**
 * The count is kept with the account it was made under, and read back only for
 * that account: on a shared phone the next person to sign in never sees (or
 * saves) the last one's count (review-m3 note 4). Built-in dhikr ids are the
 * same for everyone, so the id alone wouldn't tell.
 */
const ownerNow = () => useAuthStore.getState().user?.id ?? null;

const NO_COUNT: UnsavedCount = { typeId: null, typeName: null, count: 0 };

export function readUnsavedCount(): UnsavedCount {
  try {
    const raw = store().getString(KEY);
    if (!raw) return NO_COUNT;
    const v = JSON.parse(raw) as Partial<UnsavedCount> & { owner?: string | null };
    if ((v.owner ?? null) !== ownerNow()) return NO_COUNT;
    const count = typeof v.count === 'number' && v.count >= 0 ? Math.min(v.count, MAX_DHIKR_COUNT) : 0;
    return { typeId: typeof v.typeId === 'string' ? v.typeId : null, typeName: typeof v.typeName === 'string' ? v.typeName : null, count };
  } catch {
    return NO_COUNT;
  }
}

export function writeUnsavedCount(value: Omit<UnsavedCount, 'typeName'> & { typeName?: string | null }): void {
  if (value.count <= 0 && !value.typeId) store().remove(KEY);
  else store().set(KEY, JSON.stringify({ typeName: null, ...value, owner: ownerNow() }));
}

// ── The number each dhikr is counted to ──────────────────────────────────────

const GOALS_KEY = 'dhikr.goals';

/** Kept on the device with the account it belongs to, as the unsaved count is. */
export function readGoals(): Record<string, number> {
  try {
    const v = JSON.parse(store().getString(GOALS_KEY) ?? '{}') as { owner?: string | null; goals?: Record<string, unknown> };
    if ((v.owner ?? null) !== ownerNow()) return {};
    return Object.fromEntries(Object.entries(v.goals ?? {}).filter((e): e is [string, number] => typeof e[1] === 'number' && !countError(e[1])));
  } catch {
    return {};
  }
}

export function writeGoals(goals: Record<string, number>): void {
  store().set(GOALS_KEY, JSON.stringify({ owner: ownerNow(), goals }));
}

/** Tests only. */
export function __setDhikrStorageForTests(s: KeyValueStorage | null): void {
  storage = s;
}
