import { useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import { AppState } from 'react-native';
import { useQuranKept } from '@/features/worship/queries';
import type { Quran } from '@/quran/useQuran';
import { verseAt } from '@/quran/places';
import { PlaceKeeper } from './place';
import { nextVerse, sightOf, type Part, type Reading, type Run } from './reading';
import type { Mode } from './units';
import { Visit } from './visit';

/** The activity a reading is when nobody said otherwise. */
export const READING = 'RECITATION';
/** How often it is looked at what stands on the screen, in ms. */
const LOOK_MS = 250;
/** Under a call, the app switcher or a dark screen nobody reads. */
const AWAY: readonly string[] = ['background', 'inactive'];

/** One visit to the reader, for as long as its page is there. */
export function useVisit(kept = true): Visit {
  const [visit] = useState(() => new Visit(kept));
  useEffect(() => {
    visit.begin();
    return () => visit.end();
  }, [visit]);
  return visit;
}

const counts = new WeakMap<Quran, Map<number, number>>();
/** Arabic words in a verse; its number at the end isn't one. */
export function wordsOf(quran: Quran): (verse: number) => number {
  let known = counts.get(quran);
  if (!known) counts.set(quran, (known = new Map()));
  return (index) => {
    let n = known.get(index);
    if (n === undefined) {
      const { surah, verse } = verseAt(index);
      known.set(index, (n = Math.max(1, quran.texts.arabic(surah)[verse - 1]!.split(/\s+/).length - 1)));
    }
    return n;
  };
}

/**
 * Looks at what is on the screen, while the reader is what someone sees. `resting`: something lies over it.
 * Where nothing is kept it doesn't look at all.
 */
export function useWatch({ visit, opened, view, mode, quran, resting }: { visit: Visit; opened: number; view: RefObject<readonly Part[]>; mode: Mode; quran: Quran | null; resting: boolean }): { moveOn: (after: number) => void } {
  const { reading, kept } = visit;
  const { data, isError } = useQuranKept(kept);
  const keeper = useRef<PlaceKeeper | null>(null);
  // Once it is known where they were before. What the reader itself writes down later changes nothing here
  if (kept && !keeper.current && (data || isError)) keeper.current = new PlaceKeeper(data?.places ?? [], opened, reading.total);
  const rests = useRef(resting);
  rests.current = resting;
  useFocusEffect(
    useCallback(() => {
      if (!kept || !quran) return undefined;
      const words = wordsOf(quran);
      reading.words = words;
      let last = Date.now();
      const look = () => {
        const now = Date.now();
        // A phone that slept in between saw nothing
        const seconds = Math.min(1_000, now - last) / 1000;
        last = now;
        if (rests.current || AWAY.includes(AppState.currentState) || !view.current.length) return;
        reading.look(seconds, sightOf(view.current, mode, words));
        keeper.current?.look(reading.here, reading.total);
      };
      const leave = () => {
        look();
        keeper.current?.leave();
        visit.hold();
      };
      const timer = setInterval(look, LOOK_MS);
      const away = AppState.addEventListener('change', (next) => next !== 'active' && leave());
      return () => {
        clearInterval(timer);
        away.remove();
        leave();
      };
    }, [visit, reading, view, mode, quran, kept])
  );
  return { moveOn: useCallback((after: number) => keeper.current?.moveTo(nextVerse(after)), []) };
}

/** Null where nothing is counted. */
export const ReadingContext = createContext<Reading | null>(null);
const NEVER = () => () => undefined;
const NONE: readonly Run[] = [];
export const useRuns = (reading: Reading | null): readonly Run[] => useSyncExternalStore(reading?.subscribe ?? NEVER, reading?.runs ?? (() => NONE), () => NONE);
/** This verse is marked as read, on the page someone reads. */
export function useIsRead(verse: number): boolean {
  const reading = useContext(ReadingContext);
  const is = () => reading?.has(verse) ?? false;
  return useSyncExternalStore(reading?.subscribe ?? NEVER, is, is);
}
