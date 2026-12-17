import { ApiError } from '@/api/errors';
import { checkConnection } from '@/sync';

/** What a section needs to know of each query it can't show anything without. */
export interface LoadQuery {
  data: unknown;
  isPending: boolean;
  isError: boolean;
  error: unknown;
  fetchStatus: 'fetching' | 'paused' | 'idle';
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
 * couldn't reach Muhasabah instead of showing a skeleton until the
 * connection returns (flows/09 "Offline: logging still works").
 */
export function sectionLoad(queries: LoadQuery[]): SectionLoad {
  const failed = queries.find((q) => q.data === undefined && q.isError);
  if (failed) return { pending: false, error: failed.error };
  if (queries.some((q) => q.data === undefined && q.fetchStatus === 'paused')) return { pending: false, error: OFFLINE_ERROR };
  return { pending: queries.some((q) => q.data === undefined && q.isPending), error: null };
}

/** LoadError's Try again: checks the connection (paused queries resume once it answers) and refetches. */
export function retryLoad(queries: LoadQuery[]): void {
  void checkConnection();
  for (const q of queries) void q.refetch();
}
