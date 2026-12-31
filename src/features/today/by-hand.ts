/**
 * What a hand on a piece of the day can do with it (DaySlide): pull it up to an
 * amount, or sweep over it to have it done. The words belong to whoever asks:
 * one hand can do several, and then there is one thing said and one Undo.
 */
export interface ByHand {
  /** The amounts a pull stops at, from the least it can be to the whole of it: two for one that is only done or not. */
  stops: readonly { /** Of the whole, 0 to 1. */ part: number; /** "3 of 5 pages". */ words: string }[];
  /** Which of them it is at. */
  at: number;
  /** Puts it at a stop, and gives back what takes that back. */
  to: (stop: number) => () => void;
}

/** So many stops are easily told apart under a thumb. */
const MOST = 12;
/** What one stop is worth: numbers that people count in. */
const WORTH = [1, 2, 5, 10, 15, 20, 25, 30, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10_000, 25_000];

/**
 * The amounts on the way to `target`: every one of a few pages, every five of
 * twenty minutes, every 25 of 300. What it is at now is always among them, and
 * so is `least`, what can't be taken back here because it was logged elsewhere. `by`: nobody counts minutes one by one.
 */
export function amountsTo(target: number, now: number, least = 0, by = 1): number[] {
  const worth = WORTH.filter((w) => w >= by);
  const even = worth.find((w) => target % w === 0 && target / w <= MOST && target / w >= 3) ?? worth.find((w) => target / w <= MOST) ?? target;
  const all = new Set([least, now, target]);
  for (let n = even; n < target; n += even) if (n > least) all.add(n);
  return [...all].filter((n) => n >= least).sort((a, b) => a - b);
}
