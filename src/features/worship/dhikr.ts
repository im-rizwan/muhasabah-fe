import { plainDigits } from '@/utils/digits';
import type { KeyValueStorage } from '@/services/kv-storage';
import { personalStorage } from '@/services/personal';
import { useAuthStore } from '@/store/auth';
import type { DhikrType } from '@/api/worship';
import { TAP } from '@/utils/pointer';

/** 33 beads fill around the edge, then start again (flows/07). */
export const BEADS = 33;
/** The API refuses more (422): note 72. */
export const MAX_DHIKR_COUNT = 100_000;
export const PRESETS = [33, 100, 1000] as const;

/** How many beads are lit for a count: none at 0, all 33 at 33, then 1 again at 34. */
export function litBeads(count: number): number {
  if (count <= 0) return 0;
  const r = count % BEADS;
  return r === 0 ? BEADS : r;
}

/** Bead centres on a circle, starting at the top and going clockwise (DK-Counter). */
export function beadPositions(size: number, inset: number): { x: number; y: number }[] {
  const c = size / 2;
  const r = c - inset;
  return Array.from({ length: BEADS }, (_, i) => {
    const a = (i / BEADS) * 2 * Math.PI - Math.PI / 2;
    return { x: c + r * Math.cos(a), y: c + r * Math.sin(a) };
  });
}

const WORDS = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];

/**
 * The caption under the count: how to count until the first round is done,
 * then the rounds in words ("One round of 33", "Three rounds of 33").
 */
export function roundsCaption(count: number): string {
  const rounds = Math.floor(count / BEADS);
  if (rounds < 1) return `${TAP} the circle to count`;
  const n = rounds < WORDS.length ? WORDS[rounds] : rounds.toLocaleString('en-GB');
  return `${n} ${rounds === 1 ? 'round' : 'rounds'} of 33`;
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

/** Tests only. */
export function __setDhikrStorageForTests(s: KeyValueStorage | null): void {
  storage = s;
}
