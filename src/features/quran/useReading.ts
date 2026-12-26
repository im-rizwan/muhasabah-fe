import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { AppState } from 'react-native';
import { toast } from '@/components/ui/Toast';
import { useAuthStore } from '@/store/auth';
import { useQuranKept } from '@/features/worship/queries';
import { PlaceKeeper } from './place';
import { nextVerse, Reading } from './reading';
import { logReading, readingWords } from './readings';

/** The activity a reading is when nobody said otherwise. */
export const READING = 'RECITATION';

/**
 * One visit to the reader, wherever in the Quran it goes. Left without the question having been asked (a swipe, the
 * browser's own Back), a line at the foot of the next screen offers to log it.
 */
export function useVisit(): Reading {
  const [reading] = useState(() => new Reading());
  useEffect(
    () => () => {
      const read = reading.read();
      if (!read || useAuthStore.getState().status !== 'signedIn') return;
      reading.clear();
      toast.show({ message: `You read ${readingWords(read.from, read.to)}`, icon: 'quran', action: 'Log it', onAction: () => logReading(read.from, read.to, READING) });
    },
    [reading]
  );
  return reading;
}

/**
 * Looks once a second at what is on screen, while the reader is what someone sees. `resting`: something lies over it.
 * `kept` false: nobody is signed in, so it doesn't look at all, and nothing is written down.
 */
export function useWatch(reading: Reading, opened: number, seen: RefObject<{ first: number; last: number } | null>, resting: boolean, kept: boolean): { moveOn: (after: number) => void } {
  const { data, isError } = useQuranKept(kept);
  const keeper = useRef<PlaceKeeper | null>(null);
  // Once it is known where they were before. What the reader itself writes down later changes nothing here
  if (kept && !keeper.current && (data || isError)) keeper.current = new PlaceKeeper(data?.places ?? [], opened);
  const rests = useRef(resting);
  rests.current = resting;
  useFocusEffect(
    useCallback(() => {
      if (!kept) return undefined;
      const leave = () => keeper.current?.leave();
      const timer = setInterval(() => {
        const now = seen.current;
        if (!now || rests.current || AppState.currentState === 'background') return;
        reading.look(now.first, now.last);
        keeper.current?.look(now.first);
      }, 1000);
      const away = AppState.addEventListener('change', (next) => next !== 'active' && leave());
      return () => {
        clearInterval(timer);
        away.remove();
        leave();
      };
    }, [reading, seen, kept])
  );
  return { moveOn: useCallback((after: number) => keeper.current?.moveTo(nextVerse(after)), []) };
}
