import { tokenStore } from '@/services/tokens';
import { useAuthStore } from '@/store/auth';

/**
 * The web app's tabs share one session in localStorage (secure-storage.web.ts).
 * When another tab changes it, this tab follows at once:
 *
 * - a refresh in another tab rotated the tokens: take the new ones (in memory
 *   only; they are already saved), so this tab never sends the spent refresh
 *   token. A refresh in two tabs at once is kept apart by refresh-lock.web.ts;
 * - another tab signed out: sign out here too, without calling the server;
 * - another tab signed in while this one shows Sign in: reload into the app.
 */
const ACCESS_KEY = 'muhasabah.accessToken';
const REFRESH_KEY = 'muhasabah.refreshToken';

export function onStorageChange(e: Pick<StorageEvent, 'key' | 'storageArea'>): void {
  if (typeof localStorage === 'undefined' || e.storageArea !== localStorage) return;
  if (e.key !== null && e.key !== ACCESS_KEY && e.key !== REFRESH_KEY) return;
  const accessToken = localStorage.getItem(ACCESS_KEY);
  const refreshToken = localStorage.getItem(REFRESH_KEY);
  const status = useAuthStore.getState().status;
  if (!accessToken || !refreshToken) {
    // Both keys go together at sign-out; a half-written pair is a write in progress
    if (!refreshToken && status === 'signedIn') void useAuthStore.getState().signOut({ local: true, keepEntries: true });
    return;
  }
  const mine = tokenStore.get();
  if (status === 'signedOut') {
    window.location.reload();
    return;
  }
  if (mine?.accessToken !== accessToken || mine?.refreshToken !== refreshToken) tokenStore.adopt({ accessToken, refreshToken });
}

if (typeof window !== 'undefined') window.addEventListener('storage', onStorageChange);
