import { AppState, Platform } from 'react-native';
import { answersHere, setKeeper } from '@/api/client';
import { queryClient } from '@/api/query-client';
import { vaultApi } from '@/api/vault';
import { onServerAwake } from '@/api/wake';
import { forgetPersonal, someoneIsHere } from '@/services/personal';
import { unfinished } from '@/services/unfinished';
import { deviceCipher } from '@/vault/device-cipher';
import { keyStore } from '@/vault/key-store';
import type { Cipher } from '@/vault/format';
import type { KeyStore } from '@/vault/held';
import { alsoRetry } from '@/sync/engine';
import { isReachable, onReconnect, useSyncStatus } from '@/sync/connection';
import { Keep } from './keep';
import { MemoryShelf } from './ledger';
import { openShelf, removeShelf } from './shelf';
import { WORLD } from './world';

/** The records of whoever is signed in on this device. */
const listeners = new Set<() => void>();
/** Records came from another device, or the person's own details may have changed. */
export const onRecords = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const keep = new Keep({
  openShelf: async (userId, forNow) => {
    someoneIsHere();
    return forNow ? Object.assign(new MemoryShelf(), { close: async () => undefined }) : openShelf(userId);
  },
  removeShelf,
  cipher: deviceCipher,
  keyStore: keyStore as (cipher: Cipher, userId: string) => KeyStore,
  api: vaultApi,
  world: WORLD,
  changed: () => {
    for (const listener of listeners) listener();
    void queryClient.invalidateQueries();
  },
  forgotten: (how) => {
    forgetPersonal(how);
    // What no page shows now is asked again when one does
    queryClient.removeQueries({ type: 'inactive' });
  },
  back: (userId) => unfinished.done(userId),
});
setKeeper((asked) => keep.ask(asked));

/** While the app is in front: what another device did is fetched this often. */
const LOOK_MS = 60_000;
let watching = false;
/** Sends and fetches when the app comes to the front, leaves it, and when the server can be reached again. Once, for as long as the app runs. */
export function watchKeep(): void {
  if (watching || !answersHere()) return;
  watching = true;
  // Answers come from this device, so nothing has to wait for the internet
  const { queries, ...rest } = queryClient.getDefaultOptions();
  queryClient.setDefaultOptions({ ...rest, queries: { ...queries, networkMode: 'always' } });
  keep.state.subscribe(({ waiting, sentAt, failed, sending }) => {
    const state = !isReachable() ? 'offline' : failed ? 'error' : sending && waiting ? 'syncing' : 'online';
    useSyncStatus.setState({ state, pendingCount: waiting, needsAttention: 0, lastSyncedAt: sentAt, storedOnDevice: true });
  });
  alsoRetry(() => keep.send());
  const go = () => {
    const { standing, apart } = keep.state.getState();
    if (standing === 'asking' || apart) void keep.come();
    else void keep.send();
  };
  // How the earlier entries stand is asked when the app comes to the front, and not every minute
  const goOn = () => (keep.state.getState().apart?.own ? void keep.send() : go());
  onReconnect(go);
  onServerAwake(go);
  let looking: ReturnType<typeof setInterval> | null = null;
  const look = (on: boolean) => {
    if (looking) clearInterval(looking);
    looking = on ? setInterval(() => !stale() && goOn(), LOOK_MS) : null;
  };
  AppState.addEventListener('change', (next) => {
    keep.hideCode();
    look(next === 'active');
    go();
  });
  look(AppState.currentState !== 'background');
}

/** A page left open all day must not keep the server awake: nobody has touched it for a while. Scrolling counts, or a long read would show as a silence. */
const LEFT_ALONE_MS = 5 * 60_000;
let touched = Date.now();
if (Platform.OS === 'web' && typeof window !== 'undefined') for (const event of ['pointerdown', 'keydown', 'wheel'] as const) window.addEventListener(event, () => (touched = Date.now()), { passive: true });
const stale = () => Platform.OS === 'web' && Date.now() - touched > LEFT_ALONE_MS;
