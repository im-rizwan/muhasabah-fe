import { useEffect } from 'react';
import { rhythmKeys } from '@/api/rhythm';
import { queryClient } from '@/api/query-client';
import { localDay } from '@/features/today/date';
import { keep } from '@/ledger/here';
import { outbox } from '@/sync';
import type { Day } from './dates';
import { answerAskedAt, readAndKeep } from './queries';
import { resolveRange, type RangeChoice } from './ranges';

/**
 * Rhythm's numbers are counted before Rhythm is opened: soon after something
 * was logged, and once after the app started (a new day's range has no copy
 * from the day before). So the page opens on what was just logged, instead of
 * on the numbers from before, which then change under the eye.
 *
 * Only the range that Rhythm would open on. While Rhythm is in view it reads
 * for itself (useRhythmFreshness).
 */
const FIRST: RangeChoice = { period: 'month', offset: 0, custom: null };

/** After the last log, so that the circle, the toast and a second prayer come first. */
const AFTER_LOG_MS = 350;
/** After the start: Today is drawn, and its own reads are done. */
const AFTER_START_MS = 1_500;

let shown: RangeChoice = FIRST;
let looking = false;
/** Rhythm says which range it's on, and whether it's in view. */
export function rhythmShows(choice: RangeChoice): void {
  shown = choice;
}
export function rhythmInView(on: boolean): void {
  looking = on;
}

/** The range Rhythm opens on, as of now. */
const nextRange = (today: Day = localDay()) => resolveRange(shown, today);

async function count(): Promise<void> {
  if (looking || keep.state.getState().standing !== 'open') return;
  const { start, through } = nextRange();
  const queryKey = rhythmKeys.range(start, through);
  const at = answerAskedAt(start, through);
  // Counted already, and nothing was logged since
  if (queryClient.getQueryData(queryKey) && at > 0 && at > (outbox.lastSyncedAt ?? 0)) return;
  // Rhythm asks again itself if this fails
  await queryClient.fetchQuery({ queryKey, queryFn: () => readAndKeep(start, through), staleTime: 0 }).catch(() => undefined);
}

/** For as long as the tabs are there. */
export function useCountAhead(): void {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const soon = (ms: number) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        void count();
      }, ms);
    };
    soon(AFTER_START_MS);
    let seen = outbox.lastSyncedAt;
    const stop = outbox.subscribe((e) => {
      if (e.type !== 'drained' || outbox.lastSyncedAt === seen) return;
      seen = outbox.lastSyncedAt;
      soon(AFTER_LOG_MS);
    });
    return () => {
      stop();
      if (timer) clearTimeout(timer);
    };
  }, []);
}
