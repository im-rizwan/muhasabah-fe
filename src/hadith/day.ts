import { HADITH } from './data/hadith.generated';

/** One hadith, letter for letter as HadeethEnc.com publishes it (scripts/hadith/pack.mjs). */
export interface Hadith {
  /** Its number at HadeethEnc.com. */
  id: number;
  arabic: string;
  english: string;
  /** Who recorded it, in the source's words. */
  from: string;
  /** Its grading, in the source's words. */
  grade: string;
}

const DAY = 86_400_000;

/**
 * The hadith of a calendar day ("2026-12-28"): the list in its own order, one a day, and then from the start again.
 * Worked out here from the date alone, so nothing is asked for and nobody can tell that it was read. Everyone with the
 * same version sees the same one on the same date.
 */
export function hadithOn(day: string, list: readonly Hadith[] = HADITH): Hadith | null {
  if (!list.length) return null;
  const [y = 1970, m = 1, d = 1] = day.split('-').map(Number);
  const n = Date.UTC(y, m - 1, d) / DAY;
  return list[((n % list.length) + list.length) % list.length]!;
}
