import type { Href } from 'expo-router';

/**
 * The page a web visitor opened before the session was checked, so a reload
 * or a shared link lands where it pointed instead of on Today (web-build
 * PLAN, A7). Only the web's signed-in layout sets it; on the phone it stays
 * empty and Opening goes to Today as before.
 */
let pending: string | null = null;

/** Keeps a signed-in page's address (path and query) while the session is checked. */
export function rememberReturnTo(url: string): void {
  // Only the app's own pages: a path, never a full address or a protocol-relative one
  if (url.startsWith('/') && !url.startsWith('//') && url !== '/') pending = url;
}

/** The kept address, once: Opening, or Sign in after it, uses it instead of Today. */
export function takeReturnTo(): Href | null {
  const url = pending;
  pending = null;
  return url as Href | null;
}

/** Drops the kept address (signing out), so it can't send a later visit there. */
export function forgetReturnTo(): void {
  pending = null;
}
