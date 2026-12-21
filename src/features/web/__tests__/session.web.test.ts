import '@/smoke/__testutils__/web-mocks';
import { secureStorage } from '@/services/secure-storage';
import { tokenStore } from '@/services/tokens';
import { useAuthStore } from '@/store/auth';
import { onStorageChange } from '../session-sync.web';

/** Staying signed in on the web (web-build/PLAN.md, A5). */
beforeEach(() => localStorage.clear());

it('keeps the session in localStorage, so it outlives the tab', async () => {
  await secureStorage.set('muhasabah.refreshToken', 'r1');
  expect(localStorage.getItem('muhasabah.refreshToken')).toBe('r1');
  expect(await secureStorage.get('muhasabah.refreshToken')).toBe('r1');
  await secureStorage.remove('muhasabah.refreshToken');
  expect(localStorage.getItem('muhasabah.refreshToken')).toBeNull();
});

it('takes tokens another tab rotated, so this tab never sends a spent refresh token', async () => {
  useAuthStore.setState({ status: 'signedIn' } as never);
  await tokenStore.set({ accessToken: 'a1', refreshToken: 'r1' });
  localStorage.setItem('muhasabah.accessToken', 'a2');
  localStorage.setItem('muhasabah.refreshToken', 'r2');
  onStorageChange({ key: 'muhasabah.refreshToken', storageArea: localStorage });
  expect(tokenStore.get()).toEqual({ accessToken: 'a2', refreshToken: 'r2' });
});

it('signs this tab out, without calling the server, when another tab signs out', async () => {
  const signOut = jest.fn(async () => undefined);
  useAuthStore.setState({ status: 'signedIn', signOut } as never);
  onStorageChange({ key: 'muhasabah.refreshToken', storageArea: localStorage });
  expect(signOut).toHaveBeenCalledWith({ local: true });
});

it('ignores other keys and other storage', () => {
  const signOut = jest.fn(async () => undefined);
  useAuthStore.setState({ status: 'signedIn', signOut } as never);
  onStorageChange({ key: 'something.else', storageArea: localStorage });
  onStorageChange({ key: 'muhasabah.refreshToken', storageArea: sessionStorage });
  expect(signOut).not.toHaveBeenCalled();
});

it('keeps writes saved offline in the browser, so they survive a reload', () => {
  const { createKeyValueStorage } = jest.requireActual('@/services/kv-storage') as typeof import('@/services/kv-storage');
  const store = createKeyValueStorage('outbox-test');
  expect(store.persistent).toBe(true);
  store.set('queue', '[1]');
  const again = createKeyValueStorage('outbox-test');
  expect(again.getString('queue')).toBe('[1]');
});
