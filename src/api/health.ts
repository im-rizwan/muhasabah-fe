import { request } from './client';
import { isApiError } from './errors';

/**
 * Settings › Connection (flows/14-connection.md): /health is "Muhasabah
 * server", /health/db is "Your saved data". Both are raw answers (no
 * envelope). They go through the client like every call, so a server still
 * waking (Render's proxy) is waited out and shows "Waking things up", never
 * an error (api/wake.ts).
 */
export const healthApi = {
  server: () => request('GET /health'),
  /** 503 when the server can't reach its database: the client throws an ApiError with status 503. */
  data: () => request('GET /health/db'),
};

/** What one part of the connection was found to be. */
export type PartStatus = 'working' | 'waking' | 'unreachable' | 'down';

/**
 * How a failed /health or /health/db call reads:
 * - waking: the server was asleep and is still starting (SERVER_WAKING): calm, not a fault;
 * - unreachable: no answer at all (offline, timed out);
 * - down: it answered, and the part isn't working (a 503 from /health/db).
 */
export function partStatusOf(error: unknown): Exclude<PartStatus, 'working'> {
  if (!isApiError(error)) return 'down';
  if (error.isWaking) return 'waking';
  if (error.isNetwork || error.status === 0) return 'unreachable';
  return 'down';
}
