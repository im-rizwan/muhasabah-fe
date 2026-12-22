import { HUD_114, KAHF_13, LONG_LIFE, TWO_BLESSINGS, ZUMAR_53, type Sacred } from '@/features/welcome/sacred';
import type { Stage } from './logic';

export interface StageWords {
  title: string;
  words: string;
  quote: Sacred;
}

/**
 * What is said beside the number at each stage of life. The number is never
 * softened, and never left alone: each has something to do with today, and
 * none says that days were wasted or that it is late.
 */
export const STAGES: Record<Stage, StageWords> = {
  young: {
    title: 'Use these years while you have them',
    words: 'Nobody is promised a number. What you begin while you’re young can stay with you for life.',
    quote: KAHF_13,
  },
  building: {
    title: 'The days behind you are done. Today is still open.',
    words: 'Work, family, a hundred small things: they fill a day on their own. Keep a part of this one for what you’d want to find later.',
    quote: TWO_BLESSINGS,
  },
  middle: {
    title: 'The days ahead are still yours to fill',
    words: 'Whatever the days behind you held, a good deed today counts, and so does the next one.',
    quote: HUD_114,
  },
  near: {
    title: 'This is a smaller number, and it’s enough',
    words: 'Enough to turn back, to put something right, to pray the next prayer well. Allah forgives those who turn back to Him.',
    quote: ZUMAR_53,
  },
  past: {
    title: 'You’ve been given more',
    words: 'Each of these days is a gift, and each one is a chance to turn to Allah and change what comes after. Today is one of them.',
    quote: LONG_LIFE,
  },
};
