import { indexOf, VERSE_COUNT } from '@/quran/places';
import { unit, type Mode } from './units';

/**
 * How far someone has read, from what stands on their screen and for how long.
 * One measure for all of it: the marks beside the verses, the line at the foot,
 * the offer to log it, and the place to carry on from.
 *
 * Two eyes go down the page, verse after verse, and only over what is in sight:
 * - One reads at this person's own pace. What it has read is marked while it is still on the screen.
 * - One reads as fast as anybody can. When a verse leaves the screen at the top, it counts if that eye got through it.
 * So someone faster than their pace so far loses nothing, and what was only scrolled past doesn't count.
 */

/** From the first verse to the last, by index. */
export interface Run {
  from: number;
  to: number;
}

/** A piece of the list and how much of it can be seen, from 0 at its top to 1 at its end. */
export interface Part {
  at: number;
  from: number;
  to: number;
}
/** The same for one verse. */
export interface InSight {
  verse: number;
  from: number;
  to: number;
}

/** Arabic words a second. The whole Quran read aloud at a good speed is a little over two. */
export const PACE = 2;
const SLOWEST = 0.7;
const QUICKEST = 4.5;
/** Nobody reads faster than this: what goes by quicker was scrolled past. */
export const SKIMMED = 5;
/** So many seconds at the usual pace weigh as much as what they do themselves. */
const USUAL = 20;
/** Longer than this without moving on says nothing about how fast someone reads. */
const RESTING = 60;
/** Under this many seconds in all it was a look, not reading. */
const LOOK = 5;
/** A verse is where someone reads while more than this of it is still there. */
const GONE = 0.15;
/** Its end is there with this much of it: under the last line there is only space. */
const END = 0.93;
/** A press on a verse this far from what was read still belongs to it. */
const NEAR = 30;
/** So many verses left out in the middle of a reading are filled in. */
const GAP = 2;

/** The verses in the pieces in sight. A page of Arabic is one piece: its verses share it by their words. */
export function sightOf(parts: readonly Part[], mode: Mode, words: (verse: number) => number): InSight[] {
  if (mode === 'verses') return parts.map(({ at, from, to }) => ({ verse: at, from, to }));
  return parts.flatMap(({ at, from, to }) => {
    const { surah, from: a, to: b } = unit(mode, at);
    const first = indexOf({ surah, verse: a });
    const long = Array.from({ length: b - a + 1 }, (_, i) => words(first + i));
    const all = long.reduce((sum, n) => sum + n, 0);
    let y = 0;
    return long.flatMap((n, i) => {
      const [top, height] = [y / all, n / all];
      y += n;
      const cut = (edge: number) => Math.min(1, Math.max(0, (edge - top) / height));
      return cut(to) > cut(from) ? [{ verse: first + i, from: cut(from), to: cut(to) }] : [];
    });
  });
}

/** Goes down the page, a verse at a time. */
class Eye {
  verse = -1;
  /** Words of that verse read so far. */
  private read = 0;

  /** Reads so many words of what is in sight, and says which verses it finished. */
  go(sight: readonly InSight[], budget: number, words: (verse: number) => number): number[] {
    const done: number[] = [];
    // Through with all that is there: it waits for the next verse to come up
    if (this.verse === sight.at(-1)!.verse + 1) return done;
    let i = sight.findIndex((s) => s.verse === this.verse && (s.to - s.from > GONE || s.to < 1));
    if (i < 0) {
      i = sight.findIndex((s) => s.from < 0.05 || s.to - s.from >= 0.4 || s.to < 1);
      if (i < 0) i = sight.length - 1;
      this.at(sight[i]!.verse);
    }
    for (; ; i++) {
      const { verse, to } = sight[i]!;
      const long = words(verse);
      // Not further than what can be seen of it
      const more = Math.min(budget, Math.max(0, (to >= END ? 1 : to) * long - this.read));
      this.read += more;
      budget -= more;
      if (to < END || this.read < long - 1e-6) break;
      done.push(verse);
      if (i + 1 >= sight.length || sight[i + 1]!.verse !== verse + 1) {
        // The end of what is there. It waits at the next verse, for that to come into sight
        this.at(Math.min(verse + 1, VERSE_COUNT - 1));
        break;
      }
      this.at(sight[i + 1]!.verse);
    }
    return done;
  }
  at(verse: number): void {
    if (verse === this.verse) return;
    this.verse = verse;
    this.read = 0;
  }
}

export class Reading {
  /** How many Arabic words a verse has. Known once the text is. */
  words: (verse: number) => number = () => 12;
  /** Where they are: the verse to carry on from. -1 before anything was seen. */
  here = -1;
  /** Read and still to be logged. */
  readonly read = new Set<number>();
  /** Logged already in this visit: seeing them again counts nothing twice. */
  /** How many verses were read in this visit, logged or not. */
  total = 0;
  private readonly past = new Set<number>();
  private readonly could = new Set<number>();
  private readonly own = new Eye();
  private readonly quick = new Eye();
  private spent = 0;
  private since = 0;
  private timed = 0;
  private gone = 0;
  private top = -1;
  private told: readonly Run[] = [];
  private said = 0;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly usual = PACE) {}

  get pace(): number {
    return Math.min(QUICKEST, Math.max(SLOWEST, (this.usual * USUAL + this.gone) / (USUAL + this.timed)));
  }

  /** They have read enough for their pace to mean something. */
  get known(): boolean {
    return this.timed > USUAL;
  }

  /** What is on the screen, and for how many seconds since the last look. */
  look(seconds: number, sight: readonly InSight[]): void {
    if (!sight.length) return;
    const first = sight[0]!.verse;
    // They moved on: what left at the top counts if it could be read in that time
    if (first > this.top && this.top >= 0) this.leave(first);
    this.top = first;
    this.since = Math.min(RESTING, this.since + seconds);
    this.spent += seconds;
    for (const v of this.quick.go(sight, seconds * SKIMMED, this.words)) this.could.add(v);
    this.add(this.own.go(sight, seconds * this.pace, this.words));
    this.here = this.own.verse;
  }

  private leave(first: number): void {
    const left = [...this.could].filter((v) => v < first);
    for (const v of left) this.could.delete(v);
    if (left.length) {
      this.gone += left.reduce((sum, v) => sum + this.words(v), 0);
      this.timed += this.since;
      this.since = 0;
    }
    this.add(left);
  }

  private add(verses: readonly number[]): void {
    this.total += verses.length;
    for (const v of verses) if (!this.past.has(v)) this.read.add(v);
    const size = this.spent < LOOK ? 0 : this.read.size;
    if (size !== this.said) this.tell();
  }

  /** Each stretch that was read, in the Quran's order. Nothing after only a look. */
  runs = (): readonly Run[] => this.told;
  /** Marked on the page: it counts, or it did and is logged by now. */
  has = (verse: number): boolean => this.past.has(verse) || this.told.some((r) => verse >= r.from && verse <= r.to);

  /** "I read up to here", said on a verse: from where they began, and nothing after it. */
  upTo(verse: number): void {
    const before = runsOf([...this.read].filter((v) => v <= verse)).at(-1);
    const from = before && verse - before.to <= NEAR ? before.from : Math.min(verse, this.top < 0 ? verse : this.top);
    for (let v = from; v <= verse; v++) this.read.add(v);
    for (const v of [...this.read]) if (v > verse && v - verse <= NEAR) this.read.delete(v);
    for (const v of [...this.could]) if (v > verse) this.could.delete(v);
    this.goOn(verse);
    this.spent = Math.max(this.spent, LOOK);
    this.tell();
  }

  /** It is logged, or let go: from here on only what is new. */
  settle(runs: readonly Run[] = []): void {
    // What they took off again isn't behind them
    this.skip(runs.length ? runs : this.runs());
    this.read.clear();
    this.could.clear();
    this.spent = 0;
    const last = runs.at(-1);
    if (last) this.goOn(last.to);
    this.tell();
  }
  /** Read a little earlier, in a visit that ended without an answer. */
  adopt(runs: readonly Run[]): void {
    if (!runs.length) return;
    for (const { from, to } of runs) for (let v = from; v <= to; v++) this.read.add(v);
    this.spent = LOOK;
    this.tell();
  }
  private skip(runs: readonly Run[]): void {
    for (const { from, to } of runs) for (let v = from; v <= to; v++) this.past.add(v);
  }
  private goOn(verse: number): void {
    const next = Math.min(verse + 1, VERSE_COUNT - 1);
    this.own.at(next);
    this.quick.at(next);
    this.here = next;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  private tell(): void {
    this.said = this.spent < LOOK ? 0 : this.read.size;
    this.told = this.said ? runsOf(this.read) : [];
    for (const listener of this.listeners) listener();
  }
}

/** Verses as stretches, with a gap of a verse or two in the middle filled in. */
export function runsOf(verses: Iterable<number>): Run[] {
  const runs: Run[] = [];
  for (const v of [...verses].sort((a, b) => a - b)) {
    const last = runs.at(-1);
    if (last && v - last.to <= GAP + 1) last.to = Math.max(last.to, v);
    else runs.push({ from: v, to: v });
  }
  return runs;
}
export const countOf = (runs: readonly Run[]): number => runs.reduce((sum, { from, to }) => sum + to - from + 1, 0);

/** Where reading goes on after a verse; after the last one it begins again. */
export const nextVerse = (index: number): number => (index + 1 < VERSE_COUNT ? index + 1 : 0);
