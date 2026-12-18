// The same rule as Growth's (feat/growth-study-health, src/features/growth/shared/sectionLoad.ts);
// fold the two together once both are in main.
import { useRef } from 'react';
import { ApiError } from '@/api/errors';
import { checkConnection } from '@/sync';

/** What a section needs to know of each query it can't show anything without. */
export interface LoadQuery {
  data: unknown;
  isPending: boolean;
  isError: boolean;
  error: unknown;
  fetchStatus: 'fetching' | 'paused' | 'idle';
  /** Times its fetch has failed. A new fetch of a query with no data resets its status and error, not this. */
  errorUpdateCount?: number;
  refetch: () => Promise<unknown>;
}

/** Stands in for the error a paused query never gets: LoadError shows its network words for it. */
export const OFFLINE_ERROR = new ApiError(0, 'NETWORK_ERROR', 'Offline');

export interface SectionLoad {
  /** The first load is under way (show the skeleton after 400 ms). */
  pending: boolean;
  /** Couldn't load and nothing is cached: show LoadError, and keep what still works (logging). */
  error: unknown;
}

/**
 * Where a section's first load stands.
 *
 * Offline, TanStack pauses fetches rather than failing them (the sync module
 * drives its onlineManager): on a cold start with no connection a query stays
 * `isPending` with `fetchStatus: 'paused'` and never errors. A paused query
 * with nothing cached counts as a network failure, so the section says it
 * couldn't reach Muhasabah, and keeps logging, instead of showing a skeleton
 * until the connection returns (flows/00 "Offline: logging still works").
 */
export function sectionLoad(queries: (LoadQuery | undefined)[]): SectionLoad {
  const qs = queries.filter((q): q is LoadQuery => !!q);
  const failed = qs.find((q) => q.data === undefined && q.isError);
  if (failed) return { pending: false, error: failed.error };
  if (qs.some((q) => q.data === undefined && q.fetchStatus === 'paused')) return { pending: false, error: OFFLINE_ERROR };
  return { pending: qs.some((q) => q.data === undefined && q.isPending), error: null };
}

/**
 * sectionLoad, keeping the error on screen while a query that failed is
 * fetched again (Try again, the refresh once a write is sent): such a fetch
 * resets the query's error, and swapping the Notice for a skeleton each time
 * would make the section jump (ARCHITECTURE, Reading).
 */
export function useSectionLoad(queries: (LoadQuery | undefined)[]): SectionLoad {
  const load = sectionLoad(queries);
  const last = useRef<unknown>(null);
  const retrying = queries.some((q) => q && q.data === undefined && q.fetchStatus === 'fetching' && (q.errorUpdateCount ?? 0) > 0);
  if (load.error) last.current = load.error;
  else if (retrying && last.current) return { pending: false, error: last.current };
  else last.current = null;
  return load;
}

/** LoadError's Try again: checks the connection (paused queries resume once it answers) and refetches. */
export function retryLoad(queries: (LoadQuery | undefined)[]): void {
  void checkConnection();
  for (const q of queries) if (q) void q.refetch();
}
