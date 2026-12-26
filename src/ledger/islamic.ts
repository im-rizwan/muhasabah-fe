import type { Day } from '@/features/shared/dates';
import { tabularHijri, type HijriDate } from '@/features/shared/hijri';

/**
 * The Umm al-Qura calendar as a table: for what is counted from it (a fast on
 * the 13th, 14th and 15th). The platform has this calendar too (hijri.ts), but
 * not on every phone, and two devices of one person must never disagree about
 * which days something was asked on.
 *
 * Three hex digits for each year from 1446 on: a bit for each month, the first
 * the lowest, set when it has 30 days. islamic.test.ts holds it against the
 * platform's own.
 */
const FROM_YEAR = 1446;
/** 1 Muharram 1446, 7 July 2024, in days since 1970. */
const FROM_DAY = 19911;
const LONG = '26e55dada6d46a5b27a4d4ad56db5a754f49e92d26a563566b5baab92b2568ba9b55aada5b4da9b52a9a536276575af26d46a95552ad4bd9ba574b69b52a9552da5d4daad96b2e95e2ac9692eaad56ad65d4a';

/** The day each month begins, in days since 1970, with the one after the last. */
const BEGINS: number[] = [FROM_DAY];
for (let i = 0; i < LONG.length; i += 3) {
  const bits = parseInt(LONG.slice(i, i + 3), 16);
  for (let m = 0; m < 12; m += 1) BEGINS.push(BEGINS[BEGINS.length - 1]! + (bits & (1 << m) ? 30 : 29));
}

const DAY_MS = 86_400_000;
export const dayNumber = (day: Day): number => Date.parse(`${day}T00:00:00.000Z`) / DAY_MS;

export interface IslamicDay extends HijriDate {
  /** How many days its month has. */
  length: number;
}

/** The Islamic date of a day, the same on every device. */
export function islamicDay(day: Day): IslamicDay {
  const n = dayNumber(day);
  if (n < FROM_DAY || n >= BEGINS[BEGINS.length - 1]!) {
    const at = (by: number) => tabularHijri(new Date((n + by) * DAY_MS));
    const date = at(0);
    return { ...date, length: at(30 - date.day).day === 30 ? 30 : 29 };
  }
  let low = 0;
  let high = BEGINS.length - 1;
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if (BEGINS[mid]! <= n) low = mid;
    else high = mid;
  }
  return { day: n - BEGINS[low]! + 1, month: (low % 12) + 1, year: FROM_YEAR + Math.floor(low / 12), length: BEGINS[high]! - BEGINS[low]! };
}
