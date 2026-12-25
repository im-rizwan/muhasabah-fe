import { create } from 'zustand';
import type { Day } from '@/features/shared/dates';

/** The Log reading form. It outlives the sheet while "Choose a surah" is open. */
export interface QuranDraft {
  /** Set when editing a logged reading. */
  id: string | null;
  /** The day it was logged on, before this edit. */
  prevDate: Day | null;
  activityId: string | null;
  surahNumber: number | null;
  verses: number;
  /** The first verse, when it is known which ones were read: `verses` counts from it. */
  from: number | null;
  juz: number | null;
  date: Day;
}

export function emptyQuranDraft(date: Day): QuranDraft {
  return { id: null, prevDate: null, activityId: null, surahNumber: null, verses: 10, from: null, juz: null, date };
}

interface QuranDraftState {
  /** The form left open for the surah chooser; the Quran section reopens it on return. */
  parked: QuranDraft | null;
  park: (draft: QuranDraft) => void;
  /** The chooser's answer: the surah, then back to the form. */
  chooseSurah: (surahNumber: number) => void;
  /** The Quran section takes the parked form back (once). `surahChanged`: suggest the juz again. */
  take: () => { draft: QuranDraft; surahChanged: boolean } | null;
  surahChanged: boolean;
}

export const useQuranDraft = create<QuranDraftState>((set, get) => ({
  parked: null,
  surahChanged: false,
  park: (draft) => set({ parked: draft, surahChanged: false }),
  chooseSurah: (surahNumber) => {
    const parked = get().parked;
    if (parked) set({ parked: { ...parked, surahNumber, ...(parked.surahNumber === surahNumber ? null : { from: null }) }, surahChanged: parked.surahNumber !== surahNumber });
  },
  take: () => {
    const { parked, surahChanged } = get();
    set({ parked: null, surahChanged: false });
    return parked ? { draft: parked, surahChanged } : null;
  },
}));
