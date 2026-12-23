import { webcrypto } from 'node:crypto';
import { browserKeyStore } from '@/vault/browser-key-store';
import { webCipher } from '@/vault/webCipher';
import type { FakeAccount } from '@/vault/__testutils__/fakeVault';
import { Keep } from '../keep';
import { MemoryShelf } from '../ledger';
import { openShelf, removeShelf, type Browser } from '../locked-rows';
import { WORLD } from '../world';
import { ACCOUNT, clock, Device } from './device';
import { FakeIndexedDB, FakeLocks } from './fakeIndexedDB';

/** What one browser keeps, for all of its tabs. */
export const browser = (locks = true): Browser => ({ indexedDB: new FakeIndexedDB(), crypto: webcrypto, ...(locks ? { locks: new FakeLocks() } : null) }) as unknown as Browser;

let opening: Browser;
/** One tab of a browser: the rows and the key are the browser's, what's in memory is its own. */
export class Tab extends Device {
  parts!: Browser;
  constructor(server: FakeAccount, parts: Browser) {
    opening = parts;
    super(server, true);
    this.parts = parts;
  }
  override start(): Keep {
    // The first time it's called from Device's constructor
    const parts = this.parts ?? opening;
    this.keep = new Keep({
      openShelf: async (id, forNow) => (forNow ? Object.assign(new MemoryShelf(), { close: async () => undefined }) : openShelf(id, parts)),
      removeShelf: (id) => removeShelf(id, parts),
      cipher: () => webCipher(webcrypto as never) as never,
      keyStore: (_cipher, id) => browserKeyStore(id, parts as never) as never,
      api: this.server.api,
      world: WORLD,
      changed: () => (this.changed += 1),
      now: () => clock.now,
    });
    return this.keep;
  }
  /** This tab is closed and opened again; the others stay. */
  override async again(): Promise<this> {
    await this.keep.close();
    this.start();
    await this.keep.open(ACCOUNT);
    await this.keep.send();
    return this;
  }
}
export const tab = (server: FakeAccount, parts: Browser) => new Tab(server, parts).open();
