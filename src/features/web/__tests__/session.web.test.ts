import '@/smoke/__testutils__/web-mocks';
import { AxiosError } from 'axios';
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
  // It wasn't done here, so what this tab couldn't send yet stays, locked
  expect(signOut).toHaveBeenCalledWith({ local: true, keepEntries: true });
});

it('ignores other keys and other storage', () => {
  const signOut = jest.fn(async () => undefined);
  useAuthStore.setState({ status: 'signedIn', signOut } as never);
  onStorageChange({ key: 'something.else', storageArea: localStorage });
  onStorageChange({ key: 'muhasabah.refreshToken', storageArea: sessionStorage });
  expect(signOut).not.toHaveBeenCalled();
});

it('writes nothing about a person’s day in the browser’s readable storage, and removes what earlier versions left there', () => {
  localStorage.setItem('outbox-test\\queue', '[1]');
  const { createKeyValueStorage } = jest.requireActual('@/services/kv-storage') as typeof import('@/services/kv-storage');
  const store = createKeyValueStorage('outbox-test');
  expect(store.persistent).toBe(false);
  expect(localStorage.getItem('outbox-test\\queue')).toBeNull();
  store.set('queue', '[2]');
  expect(JSON.stringify(localStorage)).not.toContain('[2]');
});

describe('a refresh in two tabs at once', () => {
  const { __setAdapterForTests, refreshTokens } = jest.requireActual('@/api/client') as typeof import('@/api/client');
  const fresh = { accessToken: 'a3', refreshToken: 'r3' };
  let calls: string[];

  function answer(status: number) {
    __setAdapterForTests(async (config) => {
      calls.push(String(config.url));
      const data = status === 200 ? { success: true, data: fresh } : { success: false, error: { code: 'UNAUTHORIZED', message: 'Refresh token is invalid' } };
      const response = { data, status, statusText: '', headers: {}, config };
      if (status >= 400) throw new AxiosError('refused', undefined, config, undefined, response);
      return response;
    });
  }

  beforeEach(async () => {
    calls = [];
    useAuthStore.setState({ status: 'signedIn' } as never);
    await tokenStore.set({ accessToken: 'a1', refreshToken: 'r1' });
  });

  it('takes the turn by the browser lock, so only one tab spends the refresh token', async () => {
    const request = jest.fn((_name: string, run: () => Promise<unknown>) => run());
    Object.defineProperty(navigator, 'locks', { value: { request }, configurable: true });
    answer(200);
    await expect(refreshTokens()).resolves.toEqual(fresh);
    expect(request).toHaveBeenCalledWith('muhasabah.refresh', expect.any(Function));
    expect(localStorage.getItem('muhasabah.refreshToken')).toBe('r3');
    delete (navigator as { locks?: unknown }).locks;
  });

  it('uses the pair another tab saved while it waited, without asking the server', async () => {
    localStorage.setItem('muhasabah.accessToken', 'a2');
    localStorage.setItem('muhasabah.refreshToken', 'r2');
    answer(200);
    await expect(refreshTokens()).resolves.toEqual({ accessToken: 'a2', refreshToken: 'r2' });
    expect(calls).toEqual([]);
    expect(tokenStore.get()).toEqual({ accessToken: 'a2', refreshToken: 'r2' });
  });

  it('keeps the other tab’s new pair when the server refuses the token it already spent', async () => {
    __setAdapterForTests(async (config) => {
      // the other tab saves its new pair while this request is on the way
      localStorage.setItem('muhasabah.accessToken', 'a2');
      localStorage.setItem('muhasabah.refreshToken', 'r2');
      const response = { data: { success: false, error: { code: 'UNAUTHORIZED', message: 'Refresh token is invalid' } }, status: 401, statusText: '', headers: {}, config };
      throw new AxiosError('refused', undefined, config, undefined, response);
    });
    await expect(refreshTokens()).resolves.toEqual({ accessToken: 'a2', refreshToken: 'r2' });
    expect(localStorage.getItem('muhasabah.refreshToken')).toBe('r2');
    expect(tokenStore.get()?.refreshToken).toBe('r2');
  });

  it('still ends the session when the server refuses and no tab has a newer pair', async () => {
    answer(401);
    await expect(refreshTokens()).rejects.toMatchObject({ code: 'SESSION_EXPIRED' });
    expect(tokenStore.get()).toBeNull();
    expect(localStorage.getItem('muhasabah.refreshToken')).toBeNull();
  });
});

describe('the page opened before signing in', () => {
  const returnTo = jest.requireActual('../return-to') as typeof import('../return-to');

  it('keeps only the app’s own pages', () => {
    for (const bad of ['https://example.com/x', '//example.com/x', '/', 'worship']) {
      returnTo.rememberReturnTo(bad);
      expect(returnTo.takeReturnTo()).toBeNull();
    }
    returnTo.rememberReturnTo('/worship?section=quran');
    expect(returnTo.takeReturnTo()).toBe('/worship?section=quran');
    expect(returnTo.takeReturnTo()).toBeNull();
  });

  it('is dropped at sign-out, so it can’t send a later visit there', () => {
    returnTo.rememberReturnTo('/growth');
    returnTo.forgetReturnTo();
    expect(returnTo.takeReturnTo()).toBeNull();
  });
});

it('ships the real web build with an empty test-copy hook (the build script restores it)', () => {
  const fs = jest.requireActual('fs') as typeof import('fs');
  const path = jest.requireActual('path') as typeof import('path');
  const hook = fs.readFileSync(path.join(__dirname, '../../../web-demo/install.web.ts'), 'utf8');
  const code = hook.replace(/\/\*[\s\S]*?\*\//g, '').trim();
  expect(code).toBe('export {};');
});

it('takes another tab’s pair in memory only, so it never writes over a newer saved pair', async () => {
  useAuthStore.setState({ status: 'signedIn' } as never);
  await tokenStore.set({ accessToken: 'a1', refreshToken: 'r1' });
  const set = jest.spyOn(tokenStore, 'set');
  localStorage.setItem('muhasabah.accessToken', 'a2');
  localStorage.setItem('muhasabah.refreshToken', 'r2');
  onStorageChange({ key: 'muhasabah.refreshToken', storageArea: localStorage });
  expect(tokenStore.get()?.refreshToken).toBe('r2');
  expect(set).not.toHaveBeenCalled();
  set.mockRestore();
});
