/**
 * The words of the Quran and of the translation that comes with the app, as their publishers give them out
 * (scripts/quran/pack.mjs). They are large, so they load the first time they're needed: the app opens without them,
 * and the web fetches them only for someone who reads.
 *
 * The Arabic is only ever drawn by <Ayah>, in the font King Fahd Complex made for this text. In any other
 * font some of its marks are drawn wrongly. A test keeps every other file from importing it.
 */
export interface QuranTexts {
  /** The verses of a surah, word for word, each ending with its number. */
  arabic: (surah: number) => readonly string[];
  /** How many Arabic words each of its verses has. */
  counts: (surah: number) => readonly number[];
  /** In everyday spelling without marks: to search in, never to show. */
  plain: (surah: number) => readonly string[];
}

/** What a translation says of itself, shown wherever its words are. */
export interface Credit {
  language: string;
  by: string;
  version: string;
  from: string;
}

export interface Translation {
  credit: Credit;
  verses: (surah: number) => readonly string[];
  /** The translator's footnote with that number, as pointed to by "[12]" in a verse. */
  note: (number: number) => string | null;
}

export const ENGLISH_CREDIT: Credit = { language: 'English', by: 'Noor International Center', version: 'V1.1.2', from: 'QuranEnc.com' };

/** Splits a surah into its verses the first time it's asked for, and keeps them. */
function bySurah(texts: readonly string[]): (surah: number) => readonly string[] {
  const split = new Map<number, readonly string[]>();
  return (surah) => {
    let verses = split.get(surah);
    if (!verses) split.set(surah, (verses = (texts[surah - 1] ?? '').split('\n')));
    return verses;
  };
}

/** The footnotes by number: each opens with its own in brackets, and may run over several lines. */
export function footnotes(text: string): Map<number, string> {
  return new Map(text.split(/\n(?=\[\d+\] )/).map((note) => {
    const mark = /^\[(\d+)\] /.exec(note)!;
    return [Number(mark[1]), note.slice(mark[0].length)] as const;
  }));
}

/** Loads once. A load that failed (the web, offline) is tried again the next time it's asked for. */
function once<T>(load: () => Promise<T>): () => Promise<T> {
  let going: Promise<T> | null = null;
  return () => (going ??= load().catch((error: unknown) => {
    going = null;
    throw error;
  }));
}

export const loadQuran = once<QuranTexts>(async () => {
  const [{ ARABIC }, { PLAIN }] = await Promise.all([import('./data/arabic.generated'), import('./data/plain.generated')]);
  const arabic = bySurah(ARABIC);
  const counted = new Map<number, readonly number[]>();
  const counts = (surah: number) => {
    let all = counted.get(surah);
    // Each ends with its number, which isn't a word
    if (!all) counted.set(surah, (all = arabic(surah).map((verse) => Math.max(1, verse.trim().split(/\s+/).length - 1))));
    return all;
  };
  return { arabic, counts, plain: bySurah(PLAIN) };
});

export const loadEnglish = once<Translation>(async () => {
  const { ENGLISH, ENGLISH_NOTES } = await import('./data/english.generated');
  let notes: Map<number, string> | null = null;
  return {
    credit: ENGLISH_CREDIT,
    verses: bySurah(ENGLISH),
    note: (number) => (notes ??= footnotes(ENGLISH_NOTES)).get(number) ?? null,
  };
});

/** A piece of a translated verse: words, or the number of a footnote. */
export type Piece = { text: string } | { note: number };

/** "Allāh, the Eternal Refuge.[2012]": its words and its footnotes in their order, nothing left out but the brackets. */
export function pieces(verse: string): Piece[] {
  return verse.split(/\[(\d+)\]/).flatMap((part, i): Piece[] => (i % 2 ? [{ note: Number(part) }] : part ? [{ text: part }] : []));
}
