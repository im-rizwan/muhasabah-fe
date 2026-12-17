import type { ApiError } from '@/api/errors';
import type { FailureClass, WriteMethod } from './types';

/** A write that fails this many times with an answer (5xx, 429, 401 …) is parked. */
export const PARK_AFTER_ATTEMPTS = 8;

/**
 * While a write is parked and the app is open, it is tried again this often
 * (with a fresh set of attempts), so a long outage never strands it.
 */
export const PARKED_RETRY_MS = 15 * 60_000;

/**
 * Sorts a failed write (see types.ts, FailureClass).
 *
 * - A DELETE answered 404 or 410: done. The backend's Idempotency-Key covers
 *   POST only, so a DELETE retried after a lost answer finds nothing to delete.
 * - No answer (network error, timeout): offline. A cancelled request
 *   (CANCELED) says nothing about the connection, so it is retried later.
 * - 5xx, 408, 429: later, with backoff. The backend never stores a 5xx
 *   against an Idempotency-Key, so the retry runs again cleanly.
 * - 409 IDEMPOTENCY_REQUEST_IN_PROGRESS: the first try is still running on
 *   the server; later, and the same key will replay its answer.
 * - 401: the client has already tried a refresh and the "sign in again"
 *   sheet; if it still fails the session is ending, so keep the entry.
 * - Any other 4xx: rejected.
 */
export function classifyFailure(error: ApiError, method?: WriteMethod): FailureClass {
  const { status } = error;
  if (method === 'DELETE' && (status === 404 || status === 410)) return 'done';
  if (error.isNetwork) return 'offline';
  if (status === 0) return 'later';
  if (status >= 500 || status === 408 || status === 429) return 'later';
  if (status === 401) return 'later';
  if (status === 409 && error.code === 'IDEMPOTENCY_REQUEST_IN_PROGRESS') return 'later';
  return 'rejected';
}

export const BACKOFF_BASE_MS = 2_000;
export const BACKOFF_MAX_MS = 5 * 60_000;

/**
 * The longest wait a server's answer can impose (Retry-After, RateLimit-Reset).
 * Our API asks for 900 s at most; anything longer is a mistake (a proxy, an
 * epoch sent as seconds) and would otherwise freeze the queue for days.
 */
export const ASKED_WAIT_MAX_MS = 15 * 60_000;

/**
 * Delay before try number `attempts + 1`: 2 s, 4 s, 8 s … up to 5 minutes,
 * with ±20% jitter so many phones don't retry in step. An answer with a
 * wait (a 429's RateLimit-Reset, a Retry-After) waits at least that long.
 */
export function backoffDelay(attempts: number, error?: ApiError, random: () => number = Math.random): number {
  const exp = Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** Math.max(0, attempts - 1));
  const jittered = Math.round(exp * (0.8 + random() * 0.4));
  const asked = error?.retryAfterSeconds != null ? Math.min(ASKED_WAIT_MAX_MS, Math.max(0, error.retryAfterSeconds * 1000)) : 0;
  return Math.max(jittered, asked);
}

/**
 * Whether a failure holds the whole queue rather than just its write, and how
 * firmly. The failure is about the server or this client, not the write:
 * - `'asked'`: a 429 (rate limited) or any answer with a wait (Retry-After,
 *   a 429's RateLimit-Reset). No retry skips it: the server said how long.
 * - `'outage'`: a 502, 503 or 504 without one (the server or the proxy in
 *   front of it is down). Waited out with the usual backoff, which a
 *   retry (foreground, reconnect, Retry) may end.
 * - `null`: other 5xx, 408 and the rest may be one payload's trouble, so only
 *   that write (and what depends on it) waits.
 */
export function holdsWholeQueue(error: ApiError): 'asked' | 'outage' | null {
  if (error.status === 429 || error.retryAfterSeconds != null) return 'asked';
  if (error.status === 502 || error.status === 503 || error.status === 504) return 'outage';
  return null;
}
