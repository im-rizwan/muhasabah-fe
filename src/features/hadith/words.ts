import type { Hadith } from '@/hadith/day';

export const HADITH_TITLE = 'Hadith of the day';
export const HADITH_SOURCE = 'HadeethEnc.com';

/** Who recorded it and its grading, as the source has them. */
export const referenceOf = (h: Hadith): string => `${h.from} · ${h.grade}`;

/** To pass on: all of it, and where it is from. The publisher allows it unchanged and named. */
export const hadithToShare = (h: Hadith): string => [h.arabic, h.english, `${referenceOf(h)}\n${HADITH_SOURCE}, hadith ${h.id}`].join('\n\n');
