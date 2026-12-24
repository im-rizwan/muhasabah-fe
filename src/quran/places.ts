import { JUZ, PAGES, VERSES } from './data/places.generated';

/**
 * Where a verse is: its surah and number, and the page and juz of the King Fahd copy it stands on. A verse's `index`
 * counts from 0 through the whole Quran, so moving about is plain arithmetic.
 */
export interface VerseRef {
  surah: number;
  verse: number;
}

export const SURAH_COUNT = VERSES.length;
export const PAGE_COUNT = PAGES.length;
export const JUZ_COUNT = JUZ.length;

/** The index each surah begins at, and at the end how many verses there are. */
const STARTS: readonly number[] = VERSES.reduce<number[]>((starts, count) => [...starts, starts[starts.length - 1]! + count], [0]);
export const VERSE_COUNT = STARTS[SURAH_COUNT]!;

export const versesIn = (surah: number): number => VERSES[surah - 1] ?? 0;

export const isVerse = ({ surah, verse }: VerseRef): boolean => Number.isInteger(surah) && Number.isInteger(verse) && verse >= 1 && verse <= versesIn(surah);

export const indexOf = ({ surah, verse }: VerseRef): number => STARTS[surah - 1]! + verse - 1;

/** How many of `starts` are at or before `index`: the number of the part that holds it. */
function partOf(starts: readonly number[], index: number): number {
  let low = 0;
  let high = starts.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (starts[mid]! <= index) low = mid + 1;
    else high = mid;
  }
  return low;
}

export function verseAt(index: number): VerseRef {
  const surah = partOf(STARTS.slice(0, SURAH_COUNT), index);
  return { surah, verse: index - STARTS[surah - 1]! + 1 };
}

export const pageOf = (ref: VerseRef): number => partOf(PAGES, indexOf(ref));
export const juzOf = (ref: VerseRef): number => partOf(JUZ, indexOf(ref));
export const pageStart = (page: number): VerseRef => verseAt(PAGES[page - 1]!);
export const juzStart = (juz: number): VerseRef => verseAt(JUZ[juz - 1]!);

/** "67:14", as verses are named everywhere. */
export const refText = ({ surah, verse }: VerseRef): string => `${surah}:${verse}`;

/** A verse typed as "2:255", "2 255" or "2.255"; null when it isn't one, or there is no such verse. */
export function parseRef(typed: string): VerseRef | null {
  const m = /^\s*(\d{1,3})\s*[:. ]\s*(\d{1,3})\s*$/.exec(typed);
  if (!m) return null;
  const ref = { surah: Number(m[1]), verse: Number(m[2]) };
  return isVerse(ref) ? ref : null;
}
