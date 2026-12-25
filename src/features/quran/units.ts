import { indexOf, juzOf, PAGE_COUNT, pageOf, pageStart, SURAH_COUNT, VERSE_COUNT, verseAt } from '@/quran/places';

/**
 * What the reader's list is made of, one after another through the whole Quran. With a translation each verse is a block
 * of its own; the Arabic alone runs on, in stretches that end with a page or a surah.
 */
export interface Unit {
  /** Its number in the list. */
  at: number;
  surah: number;
  /** Verses of that surah. */
  from: number;
  to: number;
  /** It begins the surah, so the surah's name stands above it. */
  opens: boolean;
}

export type Mode = 'verses' | 'pages';

const PAGE_UNITS: readonly number[] = [
  ...new Set([...Array.from({ length: PAGE_COUNT }, (_, i) => indexOf(pageStart(i + 1))), ...Array.from({ length: SURAH_COUNT }, (_, i) => indexOf({ surah: i + 1, verse: 1 }))]),
].sort((a, b) => a - b);

/** How many to lay out at first, and to add at a time. A page of Arabic is as long as a dozen verses. */
export const FIRST = { verses: 8, pages: 3 } as const;
export const MORE = { verses: 12, pages: 2 } as const;

export const unitCount = (mode: Mode): number => (mode === 'verses' ? VERSE_COUNT : PAGE_UNITS.length);

export function unit(mode: Mode, at: number): Unit {
  const first = verseAt(mode === 'verses' ? at : PAGE_UNITS[at]!);
  const last = mode === 'verses' ? first : verseAt((PAGE_UNITS[at + 1] ?? VERSE_COUNT) - 1);
  return { at, surah: first.surah, from: first.verse, to: last.verse, opens: first.verse === 1 };
}

/** The unit that holds a verse, given by its index. */
export function unitOf(mode: Mode, index: number): number {
  if (mode === 'verses') return index;
  let at = PAGE_UNITS.length - 1;
  while (PAGE_UNITS[at]! > index) at--;
  return at;
}

export const units = (mode: Mode, from: number, to: number): Unit[] => Array.from({ length: to - from }, (_, i) => unit(mode, from + i));

/** "Page 562 · Juz 29" */
export const placeWords = (index: number): string => {
  const ref = verseAt(index);
  return `Page ${pageOf(ref)} · Juz ${juzOf(ref)}`;
};
