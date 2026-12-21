/**
 * Where the web app keeps the session (tokens, the account and the last
 * email): the browser's localStorage, so a person stays signed in after
 * closing the tab, as they do on the phone (the refresh token lasts 7 days
 * of use). It is readable by the page's own scripts, so the real web site must
 * be served with a strict Content Security Policy (scripts from the site
 * itself only, no third-party scripts) before it goes online: web-build/PLAN.md,
 * G2. Signing out removes it.
 *
 * The phone keeps these in the Keychain or Keystore (secure-storage.ts).
 */
function store(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    // Storage can be blocked (some private modes): the session then lasts as long as the tab
    return null;
  }
}

const memory = new Map<string, string>();

export const secureStorage = {
  async get(key: string): Promise<string | null> {
    const s = store();
    return s?.getItem(key) ?? memory.get(key) ?? null;
  },
  async set(key: string, value: string): Promise<void> {
    const s = store();
    try {
      if (s) s.setItem(key, value);
      else memory.set(key, value);
    } catch {
      // Full or blocked: keep it for this tab
      memory.set(key, value);
    }
  },
  async remove(key: string): Promise<void> {
    store()?.removeItem(key);
    memory.delete(key);
  },
};
