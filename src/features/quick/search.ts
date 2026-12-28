import type { PlaceGroup, Place } from './places';

/** "Qur’ān" and "quran" are the same word to someone in a hurry. */
export const plain = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’'‘ʿʾ`]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

const TITLE_STARTS = 4;
const TITLE_WORD = 3;
const OTHER_WORD = 2;
const NEARLY = 1;
/** Shorter words are too much alike to forgive a slip in them. */
const FORGIVEN_FROM = 5;

/** One letter wrong, missing, too many, or two the wrong way round. */
function nearly(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const rest = (x: number, y: number) => a.slice(i + x) === b.slice(i + y);
  return rest(1, 1) || rest(1, 0) || rest(0, 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(2, 2));
}

function score(word: string, title: string, titleWords: string[], others: string[]): number {
  if (title.startsWith(word)) return TITLE_STARTS;
  if (titleWords.some((w) => w.startsWith(word))) return TITLE_WORD;
  if (others.some((w) => w.startsWith(word))) return OTHER_WORD;
  // "kaabah", "notifcations": as long as what they typed so far, or the whole word
  if (word.length >= FORGIVEN_FROM && [...titleWords, ...others].some((w) => nearly(word, w) || nearly(word, w.slice(0, word.length)))) return NEARLY;
  return 0;
}

/** Said along the way, not what is looked for: "where is the qibla", "change my password". */
const SMALL = new Set('a an the my i im is are to of for in on at how do where what want need me'.split(' '));

/**
 * The places for what someone typed, the likeliest first. Every word has to
 * fit, except the small ones. It happens on the device; nothing is kept or sent.
 */
export function findPlaces(groups: readonly PlaceGroup[], typed: string): Place[] {
  const all = plain(typed).split(' ').filter(Boolean);
  const said = all.filter((w) => !SMALL.has(w));
  const words = said.length ? said : all;
  if (!words.length) return [];
  return groups
    .flatMap((g) => g.places)
    .map((place, order) => {
      const title = plain(place.title);
      const titleWords = title.split(' ');
      const others = plain(`${place.words} ${place.line ?? ''}`).split(' ').filter((w) => w && !SMALL.has(w));
      const scores = words.map((w) => score(w, title, titleWords, others));
      return { place, order, total: scores.includes(0) ? 0 : scores.reduce((a, b) => a + b, 0) };
    })
    .filter((f) => f.total > 0)
    .sort((a, b) => b.total - a.total || a.order - b.order)
    .map((f) => f.place);
}
