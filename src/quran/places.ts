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

/** The pages of a reading; none when it isn't known which verses it was. */
export const pagesRead = (surah: number, span: { from: number; to: number } | null): number => (span ? pagesOf(surah, span.from, span.to) : 0);

/** A verse typed as "2:255", "2 255" or "2.255"; null when it isn't one, or there is no such verse. */
export function parseRef(typed: string): VerseRef | null {
  const m = /^\s*(\d{1,3})\s*[:. ]\s*(\d{1,3})\s*$/.exec(typed);
  if (!m) return null;
  const ref = { surah: Number(m[1]), verse: Number(m[2]) };
  return isVerse(ref) ? ref : null;
}

/** The verses of a page or a juz, by index: from the first, up to and without the one after it. */
const pageSpan = (page: number): readonly [number, number] => [PAGES[page - 1]!, PAGES[page] ?? VERSE_COUNT];

/**
 * How many pages these verses are, counted by verse: 13 of a page's 26 are half of it. Halves of different readings make
 * a whole one, so this isn't rounded; `wholePages` does that, once, over a day.
 */
export function pagesOf(surah: number, from: number, to: number): number {
  const first = indexOf({ surah, verse: from });
  const end = indexOf({ surah, verse: to }) + 1;
  let pages = 0;
  for (let page = pageOf({ surah, verse: from }); page <= PAGE_COUNT; page++) {
    const [start, next] = pageSpan(page);
    if (start >= end) break;
    pages += (Math.min(end, next) - Math.max(first, start)) / (next - start);
  }
  return pages;
}
/** Thirds and sevenths of a page add up to a whole one, whatever a computer makes of them. */
export const wholePages = (pages: number): number => Math.floor(pages + 1e-6);

/** A reading with its verses, when they are known. An app from before they were could change the count alone: then only the count holds. */
export const spanOf = (verses: number, from: number | null | undefined, to: number | null | undefined): { from: number; to: number } | null => (from && to && to - from + 1 === verses ? { from, to } : null);
