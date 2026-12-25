import { formatCount } from '@/features/rhythm/reports';
import { AGE_63_REFERENCE, AGES_REFERENCE } from '@/features/welcome/sacred';
import { AGE, AGE_WORDS, type Ahead } from './logic';

export const daysWords = (n: number): string => `${formatCount(n)} ${n === 1 ? 'day' : 'days'}`;

/** The name of the page, and of the way to it: an "if", never a promise. */
export const TITLE = `If you lived ${AGE} years`;
/** In lunar years, so nobody of 62 by the calendar on the wall reads that they are past sixty-three. */
export const TITLE_BEYOND = `Beyond ${AGE_WORDS}`;
export const titleOf = (a: Pick<Ahead, 'left'>): string => (a.left > 0 ? TITLE : TITLE_BEYOND);

const WHERE_FROM = `${AGE} is the age at which the Prophet ﷺ passed away.`;
export const bodyOf = (a: Pick<Ahead, 'left'>): string =>
  a.left > 0 ? `${WHERE_FROM} This is an illustration, not a prediction.` : `${WHERE_FROM} These are years of the Islamic calendar, a little shorter than the usual ones.`;

/** Before a date of birth is given: what someone will see. */
export const INTRO = `${WHERE_FROM} See a life of that length as boxes: what you’ve lived, today, and what may be ahead. It’s an illustration, not a prediction.`;

export const WHY_TITLE = `Why ${AGE}?`;
/** In the app's own words: neither hadith is quoted, and neither is turned into a promise. */
export const WHY = `The Prophet ﷺ passed away at ${AGE}. He also said that the ages of his community are between sixty and seventy, and that few pass that. It isn’t a promise: only Allah knows how long anyone has.`;
export const WHY_SMALL = `${AGE_63_REFERENCE} · ${AGES_REFERENCE}. These are years of the Islamic calendar: ${AGE} of them are about 61 of the usual kind.`;

/** What a screen reader hears in place of the boxes. */
export const lifeWords = (a: Ahead): string =>
  a.left > 0
    ? `${daysWords(a.lived)} lived, and ${daysWords(a.left)} ahead with today the first of them, if you lived ${AGE_WORDS}.`
    : `${daysWords(a.lived)} lived. ${daysWords(a.beyond)} of life given beyond ${AGE_WORDS}, today included.`;

/** The one line on Today. */
export function lineOf(a: Ahead): string {
  if (a.left > 1) return `If you lived ${AGE} years, today is one of ${daysWords(a.left)} ahead`;
  if (a.left === 1) return `Today completes ${AGE_WORDS}`;
  return a.beyond === 1 ? `Today is the first day given beyond ${AGE_WORDS}` : `Today is one of ${daysWords(a.beyond)} given beyond ${AGE_WORDS}`;
}
