import { phoneKeyStore, type Held, type KeyStore } from '@/vault/held';
import { recoveryCode } from '@/vault/codes';
import { webCipher } from '@/vault/webCipher';
import type { FakeAccount } from '@/vault/__testutils__/fakeVault';
import { Keep, type Account } from '../keep';
import { MemoryShelf, type Shelf } from '../ledger';
import type { Asked } from '../server';
import { WORLD } from '../world';

export const ACCOUNT: Account = { id: 'u1', email: 'a@b.c', isEmailVerified: true, lastLoginAt: null, isActive: true, createdAt: '2026-12-01T09:00:00.000Z', updatedAt: '2026-12-01T09:00:00.000Z' };
let at = Date.parse('2026-12-23T10:00:00Z');
/** The time everywhere: some checks ask the real clock, which the tests have to have faked. */
export const clock = {
  get now() {
    return at;
  },
  set now(ms: number) {
    at = ms;
    jest.setSystemTime(ms);
  },
};
export const DAY_MS = 86_400_000;
export const today = () => new Date(clock.now).toISOString().slice(0, 10);

/** Notes the code of every account key that is made: 32 random bytes and then 16. The app throws the first one away unseen. */
export function listening<C extends { random(n: number): Uint8Array }>(cipher: C, made: string[]): C {
  let key = false;
  return Object.assign(Object.create(cipher) as C, {
    random: (n: number) => {
      const bytes = cipher.random(n);
      if (key && n === 16) made.push(recoveryCode(bytes));
      key = n === 32;
      return bytes;
    },
  });
}

/** A phone or a browser, whose storage outlives the app. */
export class Device {
  readonly shelves = new Map<string, MemoryShelf>();
  /** What a phone wrote in its Keychain, and what a browser keeps. */
  key: string | null = null;
  kept: Held | null = null;
  changed = 0;
  /** The codes of the keys made here, in the order they were made. */
  readonly codes: string[] = [];
  /** The one of the first key, which nobody sees in the app. */
  get firstCode(): string {
    return this.codes[0]!;
  }
  keep: Keep;
  constructor(readonly server: FakeAccount, readonly browser = false) {
    this.keep = this.start();
  }
  /** The app is started, with what the device had. */
  start(): Keep {
    const cipher = listening(webCipher(), this.codes);
    const phone = phoneKeyStore(cipher, { get: async () => this.key, set: async (v) => void (this.key = v), remove: async () => void (this.key = null) });
    const browser: KeyStore = { keepsAccountKey: false, load: async () => this.kept, save: async (h) => void (this.kept = h), clear: async () => void (this.kept = null) };
    this.keep = new Keep({
      openShelf: async (id, forNow) => {
        if (forNow) return Object.assign(new MemoryShelf() as Shelf, { close: async () => undefined });
        const shelf = this.shelves.get(id) ?? new MemoryShelf();
        this.shelves.set(id, shelf);
        return Object.assign(shelf as Shelf, { close: async () => undefined });
      },
      removeShelf: async (id) => void this.shelves.delete(id),
      cipher: () => cipher as never,
      keyStore: () => (this.browser ? browser : (phone as never)),
      api: this.server.api,
      world: WORLD,
      changed: () => (this.changed += 1),
      now: () => clock.now,
    });
    return this.keep;
  }
  /** The app is closed and opened again. */
  async again(): Promise<this> {
    this.start();
    await this.keep.open(ACCOUNT);
    await this.keep.send();
    return this;
  }
  async open(): Promise<this> {
    await this.keep.open(ACCOUNT);
    return this;
  }
  ask = async (method: Asked['method'], path: string, body?: unknown, query?: Asked['query']) => {
    const { status, body: answer } = await this.keep.ask({ method, path, body, query });
    if (status >= 400) throw new Error(JSON.stringify(answer));
    return answer as { data: any };
  };
  /** Something to look for later: a list of their own, which has no day. */
  add = async (name: string) => void (await this.ask('POST', '/customization/intentions', { name }));
  has = async (): Promise<string[]> => ((await this.ask('GET', '/customization/intentions')).data as { name: string; isSystem?: boolean; userId?: string | null }[]).filter((i) => i.name.startsWith('my ')).map((i) => i.name.slice(3)).sort();
  prayers = async () => ((await this.ask('GET', '/tracking/prayers/daily', undefined, { limit: 100 })).data.items as { prayerName: string }[]).map((p) => p.prayerName).sort();
  pray = (prayerName: string, date = '2026-12-23') => this.ask('POST', '/tracking/prayers/daily', { prayerName, prayerStatusId: 'PRAYED_ON_TIME', date });
  get state() {
    return this.keep.state.getState();
  }
  get standing() {
    return this.state.standing;
  }
  get held(): Held | null {
    return this.browser ? this.kept : this.key ? (JSON.parse(this.key) as Held) : null;
  }
}
