import { refText } from '../places';
import { findVerses, plainArabic, plainLatin } from '../search';
import { loadEnglish, loadQuran, type QuranTexts, type Translation } from '../text';

let texts: QuranTexts;
let english: Translation;
beforeAll(async () => {
  [texts, english] = await Promise.all([loadQuran(), loadEnglish()]);
});
const find = (q: string) => findVerses(texts, english, q).map(refText);

it('finds Arabic however it is typed: with or without marks, hamzas and dots', () => {
  expect(find('اللطيف الخبير')).toEqual(['6:103', '67:14']);
  expect(find('اللَّطِيفُ الْخَبِيرُ')).toEqual(['6:103', '67:14']);
  // Everyday spelling, where the Quran's own has a small alif
  expect(find('الصراط المستقيم')).toContain('1:6');
  expect(find('قل هو الله احد')[0]).toBe('112:1');
  // What is written joined to a word doesn't hide it: wa, bi, al
  expect(find('رحمن')).toEqual(expect.arrayContaining(['1:1', '1:3', '17:110']));
  expect(find('صبر')).toContain('103:3');
  expect(find('اية الكرسي')).toEqual([]);
});

it('finds the translation without its dots, its brackets and its footnote numbers', () => {
  expect(find('Eternal Refuge')).toEqual(['112:2']);
  expect(find('allah the eternal refuge')).toEqual(['112:2']);
  expect(find('Subtle, the Aware').slice(0, 1)).toEqual(['6:103']);
  // The words as typed come first, then verses that have each of them
  const patience = find('patience and prayer');
  expect(patience.slice(0, 2)).toEqual(['2:45', '2:153']);
  expect(new Set(patience).size).toBe(patience.length);
});

it('a word begins as it was typed, and too little finds nothing', () => {
  expect(find('efuge')).toEqual([]);
  expect([find('a'), find('  '), find('…'), find('12')]).toEqual([[], [], [], expect.any(Array)]);
});

it('plain letters', () => {
  expect(plainArabic('ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ')).toBe('الرحمن الرحيم');
  expect(plainLatin('Say, "He is Allāh, [who is] One,[2011]')).toBe('say he is allah who is one');
  expect(plainLatin('Ibrāhīm’s Kaʿbah')).toBe('ibrahims kabah');
});
