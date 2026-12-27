import { SURAH_COUNT, type VerseRef } from './places';
import type { QuranTexts, Translation } from './text';

/**
 * Finds verses by their words, on the device, in the Arabic and in the translation. Marks, dots under Latin letters and
 * the ways one letter can be written make no difference: people type what their keyboard has.
 */
const ARABIC = /[\u0621-\u064a]/;

export function plainArabic(text: string): string {
  return text
    .replace(/[\u0610-\u061a\u0640\u064b-\u065f\u0670\u06d6-\u06ed]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ىئ]/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ة/g, 'ه')
    .replace(/ء/g, '')
    .replace(/[^\u0621-\u064a]+/g, ' ')
    .trim();
}

export function plainLatin(text: string): string {
  return text
    .replace(/\[\d+\]/g, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’‘ʿʾ`]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

interface Row extends VerseRef {
  text: string;
}
/** Every verse ready to look through, made at the first search: a space at each end, so a word's beginning can be asked for. */
const ready = new WeakMap<object, Row[]>();
function rowsOf(of: object, verses: (surah: number) => readonly string[], plain: (text: string) => string): Row[] {
  let rows = ready.get(of);
  if (!rows) {
    rows = Array.from({ length: SURAH_COUNT }, (_, s) => verses(s + 1).map((text, v) => ({ surah: s + 1, verse: v + 1, text: ` ${plain(text)} ` }))).flat();
    ready.set(of, rows);
  }
  return rows;
}

/**
 * The verses with these words: first those that have them as typed, one after another, then those that have each of them
 * somewhere. A word begins as it was typed, and in Arabic it may have what is written joined to it before it (wa, fa, bi,
 * li, al).
 */
export function findVerses(texts: QuranTexts, translation: Translation, typed: string): VerseRef[] {
  const arabic = ARABIC.test(typed);
  const words = arabic ? plainArabic(typed) : plainLatin(typed);
  if (words.length < 2) return [];
  const rows = arabic ? rowsOf(texts, texts.plain, plainArabic) : rowsOf(translation, translation.verses, plainLatin);
  const starts = (w: string) => new RegExp(` ${arabic ? '(?:[وفبكلس]{0,2}(?:ال)?)?' : ''}${w}`);
  const [whole, each] = [starts(words), words.split(' ').map(starts)];
  const together: VerseRef[] = [];
  const apart: VerseRef[] = [];
  for (const { surah, verse, text } of rows) {
    if (whole.test(text)) together.push({ surah, verse });
    else if (each.length > 1 && each.every((w) => w.test(text))) apart.push({ surah, verse });
  }
  return [...together, ...apart];
}
