import { onlineManager } from '@tanstack/react-query';
import type { AxiosInstance } from 'axios';
import { create } from 'zustand';
import { toApiError } from '@/api/errors';
import { isServerCold } from '@/api/wake';
import type { ConnectionState } from './types';

export interface SyncStatus {
  state: ConnectionState;
  /** Writes saved on the device and not yet sent. */
  pendingCount: number;
  /** When a write last reached the server (ms epoch), or null. */
  lastSyncedAt: number | null;
  /**
   * Writes that failed again and again and are parked: kept on the device,
   * tried again on reconnect, foreground, app start, `retrySync()` and every
   * 15 minutes while the app is open. Settings › Connection shows them.
   */
  needsAttention: number;
  /**
   * False when the device storage (MMKV) couldn't open, so writes waiting to
   * sync are kept in memory only and lost if the app is closed. Expected in
   * Expo Go and Jest; in a store build it is a fault Settings should show.
   */
  storedOnDevice: boolean;
}

/** Connection and sync status, for screens: `useSyncStatus((s) => s.state)`. */
export const useSyncStatus = create<SyncStatus>(() => ({
  state: 'online',
  pendingCount: 0,
  lastSyncedAt: null,
  needsAttention: 0,
  storedOnDevice: true,
}));

// ---------------------------------------------------------------------------
// Reachability: from what requests do, plus a light /health ping while down
// ---------------------------------------------------------------------------

const PROBE_DELAYS_MS = [3_000, 5_000, 10_000, 20_000, 30_000];
const PROBE_TIMEOUT_MS = 5_000;
/** A server that may be asleep takes longer to answer its first ping (api/wake.ts). */
const COLD_PROBE_TIMEOUT_MS = 20_000;

type Probe = () => Promise<boolean>;

let reachable = true;
let probe: Probe | null = null;
let probeTimer: ReturnType<typeof setTimeout> | null = null;
let probeRound = 0;
const regainedListeners = new Set<() => void>();

function setState(state: ConnectionState): void {
  if (useSyncStatus.getState().state !== state) useSyncStatus.setState({ state });
}

/** Whether the server could be reached last time we asked. */
export function isReachable(): boolean {
  return reachable;
}

/** A request got an answer (any status): the server is reachable. */
export function markReachable(): void {
  if (reachable) return;
  reachable = true;
  stopProbe();
  onlineManager.setOnline(true);
  if (useSyncStatus.getState().state === 'offline') setState('online');
  for (const listener of regainedListeners) listener();
}

/** A request got no answer: treat the server as unreachable until a ping gets through. */
export function markUnreachable(): void {
  if (!reachable) return;
  reachable = false;
  onlineManager.setOnline(false);
  setState('offline');
  probeRound = 0;
  scheduleProbe();
}

/** Called when the connection comes back (after markUnreachable). */
export function onReconnect(listener: () => void): () => void {
  regainedListeners.add(listener);
  return () => regainedListeners.delete(listener);
}

/** Ping now (on foreground, or the person pressed Retry while offline). */
export async function checkConnection(): Promise<boolean> {
  if (!probe) return reachable;
  const ok = await probe().catch(() => false);
  if (ok) markReachable();
  else if (reachable) markUnreachable();
  return ok;
}

function scheduleProbe(): void {
  stopProbe();
  if (!probe) return;
  const delay = PROBE_DELAYS_MS[Math.min(probeRound, PROBE_DELAYS_MS.length - 1)] ?? PROBE_DELAYS_MS[0];
  probeRound += 1;
  probeTimer = setTimeout(() => {
    probeTimer = null;
    void checkConnection().then((ok) => {
      if (!ok && !reachable) scheduleProbe();
    });
  }, delay);
}

function stopProbe(): void {
  if (probeTimer) clearTimeout(probeTimer);
  probeTimer = null;
}

/**
 * Watches every request on `http`: an answer means reachable, no answer
 * means unreachable. While unreachable, GET /health is pinged with growing
 * gaps (3 s up to 30 s). Call once at startup.
 */
export function installConnectionObserver(http: AxiosInstance): () => void {
  probe = async () => {
    try {
      // _wakePing: a proxy 503 while the server starts already proves the connection; don't wait it out here
      await http.get('/health', { skipAuth: true, timeout: isServerCold() ? COLD_PROBE_TIMEOUT_MS : PROBE_TIMEOUT_MS, _wakePing: true });
      return true;
    } catch (error) {
      // Any HTTP answer (even 503) means we can reach the server
      return toApiError(error).status !== 0;
    }
  };
  const id = http.interceptors.response.use(
    (response) => {
      markReachable();
      return response;
    },
    (error) => {
      const apiError = toApiError(error);
      if (apiError.code === 'CANCELED') throw error;
      if (apiError.status === 0) markUnreachable();
      else markReachable();
      throw error;
    }
  );
  return () => {
    http.interceptors.response.eject(id);
    stopProbe();
    probe = null;
  };
}

/** Tests only. */
export function __resetConnectionForTests(): void {
  stopProbe();
  reachable = true;
  probe = null;
  probeRound = 0;
  regainedListeners.clear();
  useSyncStatus.setState({ state: 'online', pendingCount: 0, lastSyncedAt: null, needsAttention: 0 });
}
