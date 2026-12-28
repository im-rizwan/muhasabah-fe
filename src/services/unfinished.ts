import { Platform } from 'react-native';
import { createKeyValueStorage, type KeyValueStorage } from './kv-storage';

/**
 * Someone left this phone, and it refused to remove something of theirs, as a
 * full one can. The app says so and offers to try again. For when it is closed
 * instead, this remembers whose it was and what was to go, and the next start
 * does the rest (store/auth.ts). Only an account's id, never why or what.
 *
 * Not in the keychain, which may be what refuses. The web has none: a browser
 * removes both at once, or waits for the tab that still has them open.
 */
export interface Unfinished {
  /** Their entries and key: only where the ledger itself has them down to go (`Keep.leaves`). */
  records: boolean;
  /** Some weren't sent, so their entries stay here, locked, and it's still known whose they are. */
  stays: boolean;
  /** They are still signed in here. False once somebody else is. */
  session: boolean;
  /** The account itself is gone, so nothing of theirs stays at all. */
  deleted: boolean;
}

let storage: KeyValueStorage | null = null;
const store = () => (storage ??= createKeyValueStorage('leaving'));

export const unfinished = {
  all(): [string, Unfinished][] {
    if (Platform.OS === 'web') return [];
    try {
      return store().keys().map((id) => [id, JSON.parse(store().getString(id)!) as Unfinished]);
    } catch {
      return [];
    }
  },
  /** Never throws: there may be no room for this either. */
  note(id: string, what: Unfinished): void {
    if (Platform.OS === 'web') return;
    try {
      store().set(id, JSON.stringify(what));
    } catch {
      // The app has said it, and that has to do
    }
  },
  done(id: string): void {
    const rest = this.all();
    if (rest.some(([one]) => one === id)) store().clear(rest.map(([one]) => one).filter((one) => one !== id));
  },
  /** `id` signed in here: what is on the phone is theirs again, and nobody else's session is. The same is done wherever their entries are opened (ledger/here.ts). */
  signedIn(id: string): void {
    this.done(id);
    for (const [one, what] of this.all()) if (what.session) this.note(one, { ...what, session: false });
  },
};
