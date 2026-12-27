import { VERSE_COUNT } from '@/quran/places';

/** A verse this many seconds in sight stayed there; less is scrolled past. */
const STAYED = 2;
/** A page open for less than this was looked at, not read: then there is nothing to ask. */
const READ = 15;
/** Verses short enough to go by between two looks, in the middle of what was read. */
const GAP = 2;

/**
 * What was on screen while someone read, looked at once a second: from which verse to which. It only ever makes an
 * offer. A page being open isn't reading, so nothing is logged from it by itself.
 */
export class Reading {
  /** Seconds in sight, and of those at the top, by verse. */
  private readonly inSight = new Map<number, number>();
  private readonly atTop = new Map<number, number>();
  /** They were asked, or said no: it isn't offered again. */
  answered = false;

  look(first: number, last: number): void {
    for (let v = first; v <= last; v++) this.inSight.set(v, (this.inSight.get(v) ?? 0) + 1);
    this.atTop.set(first, (this.atTop.get(first) ?? 0) + 1);
    // They read on after an answer
    if (this.answered && this.atTop.size > 1) this.answered = false;
  }

  /** Begins again, once what was read is logged or let go. */
  clear(): void {
    this.inSight.clear();
    this.atTop.clear();
    this.answered = true;
  }

  /** The stretch they spent longest on, by index; null when there was none to speak of. */
  read(): { from: number; to: number } | null {
    if (this.answered) return null;
    const stayed = [...this.inSight].filter(([, s]) => s >= STAYED).map(([v]) => v).sort((a, b) => a - b);
    let best: { from: number; to: number; seconds: number } | null = null;
    for (let i = 0; i < stayed.length; ) {
      let end = i;
      while (end + 1 < stayed.length && stayed[end + 1]! - stayed[end]! <= GAP) end++;
      const [from, to] = [stayed[i]!, stayed[end]!];
      let seconds = 0;
      for (const [v, s] of this.atTop) if (v >= from && v <= to) seconds += s;
      if (seconds >= READ && seconds > (best?.seconds ?? 0)) best = { from, to, seconds };
      i = end + 1;
    }
    return best && { from: best.from, to: best.to };
  }
}

/** Where reading goes on after a verse; after the last one it begins again. */
export const nextVerse = (index: number): number => (index + 1 < VERSE_COUNT ? index + 1 : 0);
