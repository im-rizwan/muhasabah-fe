import { verseAt, VERSE_COUNT } from '@/quran/places';
import type { QuranTexts, Translation } from '@/quran/text';
import { sightOf, type InSight, type Part } from '../reading';

/** How tall a phone's page is, and about how tall each verse stands on it at the usual sizes. */
export const PAGE = 720;
export interface Book {
  words: (verse: number) => number;
  tall: (verse: number) => number;
}
export function bookOf(texts: QuranTexts, english: Translation): Book {
  const arabic = (v: number) => texts.arabic(verseAt(v).surah)[verseAt(v).verse - 1]!;
  return {
    words: (v) => Math.max(1, arabic(v).split(/\s+/).length - 1),
    tall: (v) => 64 + Math.ceil(arabic(v).length / 62) * 54 + Math.ceil(english.verses(verseAt(v).surah)[verseAt(v).verse - 1]!.length / 46) * 25 + (verseAt(v).verse === 1 ? 190 : 0),
  };
}

/** Always the same random numbers. */
export function numbers(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Session {
  start: number;
  /** Arabic words a second. */
  speed: number;
  seconds: number;
  /** `pages`: reads down to `line` of the page and moves on by one stroke. `steady`: moves with every line. */
  way: 'pages' | 'steady';
  line: number;
  /** Goes past so many verses first, at a stroke. */
  past?: number;
}
export interface Truth {
  /** The first verse they read, and the one they are at: what is before it they finished. */
  from: number;
  at: number;
}

/** Someone reads. `see` gets what is on the screen every quarter of a second; what they really read comes back. */
export function reads(book: Book, { start, speed, seconds, way, line, past = 0 }: Session, see: (sight: InSight[], y: number) => void): Truth {
  const tops = [0];
  const top = (i: number): number => {
    while (tops.length <= i) tops.push(tops.at(-1)! + book.tall(start + tops.length - 1));
    return tops[i]!;
  };
  let y = 0;
  const show = () => {
    const parts: Part[] = [];
    for (let i = 0; start + i < VERSE_COUNT && top(i) < y + PAGE; i++) {
      const height = top(i + 1) - top(i);
      const [a, b] = [Math.max(0, (y - top(i)) / height), Math.min(1, (y + PAGE - top(i)) / height)];
      if (b > a) parts.push({ at: start + i, from: a, to: b });
    }
    see(sightOf(parts, 'verses', book.words), y);
  };
  // A stroke goes by some screens in a second and comes to rest with a verse at the top
  while (y < top(past)) {
    y = Math.min(top(past), y + PAGE * 0.7);
    show();
  }
  let at = past;
  let part = 0;
  let goal = y;
  for (let t = 0; t < seconds && start + at < VERSE_COUNT - 1; t += 0.25) {
    show();
    part += (speed * 0.25) / book.words(start + at);
    while (part >= 1 && start + at < VERSE_COUNT - 1) {
      part = (part - 1) * (book.words(start + at) / book.words(start + at + 1));
      at += 1;
    }
    const eye = top(at) + part * (top(at + 1) - top(at));
    if (way === 'steady') goal = Math.max(goal, eye - PAGE * line);
    else if (eye - y > PAGE * line) goal = eye - PAGE * 0.1;
    y = Math.min(Math.max(goal, y), y + 350);
  }
  return { from: start + past, at: start + at };
}

/** Many readings, all different: short and long ones, slow and quick readers, surahs with long and with short verses. */
export function sessions(count: number, random = numbers(7)): Session[] {
  return Array.from({ length: count }, () => ({
    start: Math.floor(random() * (VERSE_COUNT - 400)),
    speed: 0.9 + random() * 3,
    seconds: 4 + random() ** 2 * 300,
    way: random() < 0.5 ? 'pages' : 'steady',
    line: 0.25 + random() * 0.55,
    past: random() < 0.25 ? 5 + Math.floor(random() * 30) : 0,
  }));
}
