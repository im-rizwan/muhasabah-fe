import { create } from 'zustand';
import { healthApi, partStatusOf, type PartStatus } from '@/api/health';
import type { IconName } from '@/components/ui/Icon';
import { clockOf } from '@/features/prayer-times/time';
import { localDay } from '@/features/today/date';
import { WAKING_COPY } from '@/features/shared/server-waking';
import { retrySync, type SyncStatus } from '@/sync';

/**
 * Settings › Connection (SV-Status, SV-Checking, SV-Database-down,
 * SV-Synced; flows/14-connection.md). "Muhasabah server" is GET /health,
 * "Your saved data" is GET /health/db. No technical words on screen.
 */

export interface ConnectionCheck {
  checking: boolean;
  /** null until the first check this run of the app. */
  server: PartStatus | null;
  /** null until known; not checked while the server itself can't be reached. */
  data: PartStatus | null;
  /** When each part was first found not working, in this run of failures (ms). */
  serverDownSince: number | null;
  dataDownSince: number | null;
}

const INITIAL: ConnectionCheck = { checking: false, server: null, data: null, serverDownSince: null, dataDownSince: null };

/** The last check, kept while the app runs so the screen opens on it while it checks again (SV-Checking). */
export const useConnectionCheck = create<ConnectionCheck>(() => INITIAL);

/** A check that answers at once still reads as one: "Checking" stays this long, so the button doesn't flicker. */
export const MIN_CHECKING_MS = 500;

const isDown = (s: PartStatus | null) => s === 'unreachable' || s === 'down';

let inFlight: Promise<void> | null = null;

/**
 * Asks both parts, one after the other (the data can't be reached without
 * the server), then sends what is waiting if the server answered. A server
 * still waking is waited out by the client and reads as "Waking up".
 */
export function checkConnectionNow(now: () => number = Date.now): Promise<void> {
  if (inFlight) return inFlight;
  const startedAt = now();
  useConnectionCheck.setState({ checking: true });
  inFlight = (async () => {
    let server: PartStatus;
    let data: PartStatus | null;
    try {
      await healthApi.server();
      server = 'working';
    } catch (error) {
      server = partStatusOf(error);
    }
    if (server === 'working') {
      try {
        await healthApi.data();
        data = 'working';
      } catch (error) {
        data = partStatusOf(error);
      }
    } else {
      data = null;
    }
    const left = MIN_CHECKING_MS - (now() - startedAt);
    if (left > 0) await new Promise((resolve) => setTimeout(resolve, left));
    const at = now();
    const before = useConnectionCheck.getState();
    useConnectionCheck.setState({
      checking: false,
      server,
      data,
      serverDownSince: isDown(server) ? (before.serverDownSince ?? at) : null,
      // Unknown while the server can't be reached: keep when it was last seen down
      dataDownSince: data === null ? before.dataDownSince : isDown(data) ? (before.dataDownSince ?? at) : null,
    });
    // The person asked: whatever is waiting (parked included) goes now
    if (server === 'working') void retrySync();
  })().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

/** The phone went offline while the screen is open: the server can't be reached from here. */
export function noteOffline(at: number = Date.now()): void {
  const s = useConnectionCheck.getState();
  useConnectionCheck.setState({ server: 'unreachable', serverDownSince: s.serverDownSince ?? at });
}

/** Tests only. */
export function __resetConnectionCheckForTests(): void {
  inFlight = null;
  useConnectionCheck.setState(INITIAL);
}

// ---------------------------------------------------------------------------
// What the screen says
// ---------------------------------------------------------------------------

/** "3 entries", "1 entry" (the design's word for logs waiting to sync). */
export const entries = (n: number) => `${n} ${n === 1 ? 'entry' : 'entries'}`;

const EXPLAIN = 'What you log is saved on this device first, then sent to your account.';
const SAFE = 'Your entries are safe on this device, and they’ll go up by themselves when it’s back.';
// PROPOSED: the design draws a waiting row only for the saved data (SV-Database-down)
const NOTHING_WAITING = 'Anything you log is saved on this device, and goes up by itself when it’s back.';

/** "just now", "at 16:42 today", "yesterday at 21:05", "on 12 December at 9:30" (the device's clock). */
export function syncedWhen(at: number, now: number = Date.now()): string {
  if (now - at < 60_000) return 'just now';
  const clock = clockOf(new Date(at).toISOString());
  const day = localDay(new Date(at));
  if (day === localDay(new Date(now))) return `at ${clock} today`;
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (day === localDay(yesterday)) return `yesterday at ${clock}`;
  const date = new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
  return `on ${date} at ${clock}`;
}

export type Headline =
  /** The raised card (SV-Status, SV-Synced). */
  | { kind: 'card'; title: string; body: string }
  /** A Notice (SV-Database-down): something is waiting or can't be reached. */
  | { kind: 'notice'; title: string; body: string; icon: IconName };

export interface PartRow {
  icon: IconName;
  value: string;
  subtitle?: string;
}

export interface ConnectionView {
  headline: Headline;
  server: PartRow;
  data: PartRow;
  /** Writes are waiting and the device couldn't open its storage: they'd be lost if the app closed. */
  memoryOnly: boolean;
}

export interface ConnectionInput {
  check: ConnectionCheck;
  sync: Pick<SyncStatus, 'state' | 'pendingCount' | 'needsAttention' | 'lastSyncedAt' | 'storedOnDevice'>;
  /** A request is waiting on the server to start (api/wake.ts). */
  waking: boolean;
  now?: number;
}

const WORKING: PartRow = { icon: 'check', value: 'Working' };
// PROPOSED: before the first answer of this run
const CHECKING: PartRow = { icon: 'clock', value: 'Checking' };
// PROPOSED: the server asleep and starting is never a fault (api/wake.ts)
const WAKING: PartRow = { icon: 'clock', value: 'Waking up', subtitle: WAKING_COPY.body };

function downRow(since: number | null): PartRow {
  return since === null ? { icon: 'clock', value: 'Waiting' } : { icon: 'clock', value: 'Waiting', subtitle: `Not reachable since ${clockOf(new Date(since).toISOString())}` };
}

function partRow(status: PartStatus | null, since: number | null): PartRow {
  if (status === null) return CHECKING;
  if (status === 'working') return WORKING;
  if (status === 'waking') return WAKING;
  return downRow(since);
}

/** The whole screen from the last check and the sync status. */
export function connectionView({ check, sync, waking, now = Date.now() }: ConnectionInput): ConnectionView {
  const pending = sync.pendingCount;
  // What requests found since the check wins: offline now, or a request waiting on the server to start
  const server: PartStatus | null = sync.state === 'offline' ? 'unreachable' : waking ? 'waking' : check.server;
  const serverUp = server === 'working';
  const data: PartStatus | null = serverUp ? check.data : null;

  const serverRow = partRow(server, check.serverDownSince);
  // Can't be reached without the server: waiting with it (no time of its own), or still checking
  const dataRow = serverUp || server === null ? partRow(data, check.dataDownSince) : { icon: 'clock' as const, value: 'Waiting' };

  const waitingTitle = `${entries(pending)} waiting to sync`;
  let headline: Headline;
  if (server === 'waking') {
    headline = {
      kind: 'notice',
      icon: 'clock',
      // PROPOSED: the waking words of features/shared/server-waking.tsx, with what is safe
      title: pending ? waitingTitle : 'Waking things up',
      body: `Muhasabah is starting after a rest, which can take up to a minute. ${pending ? 'Your entries are safe on this device, and they’ll go up by themselves when it’s ready.' : 'Anything you log still saves on this device.'}`,
    };
  } else if (isDown(server)) {
    headline = {
      kind: 'notice',
      icon: 'alert',
      // PROPOSED: the design draws the saved data down (SV-Database-down); the server and the phone's connection follow it
      title: pending ? waitingTitle : 'Muhasabah can’t be reached right now',
      body: pending ? `Muhasabah can’t be reached right now. ${SAFE}` : NOTHING_WAITING,
    };
  } else if (serverUp && isDown(data)) {
    headline = {
      kind: 'notice',
      icon: 'alert',
      title: pending ? waitingTitle : 'Your saved data can’t be reached right now',
      body: pending ? `Your saved data can’t be reached right now. ${SAFE}` : NOTHING_WAITING,
    };
  } else if (pending && (sync.needsAttention || sync.state === 'error')) {
    // Parked, or a send just failed and waits to try again: not going up right now (as Settings' row says)
    headline = {
      kind: 'notice',
      icon: 'alert',
      title: waitingTitle,
      // PROPOSED: writes the server failed again and again, kept and retried (parked)
      body: 'They couldn’t be sent yet. They’re safe on this device, and they’ll go up by themselves. Check again to send them now.',
    };
  } else if (pending) {
    // PROPOSED: writes going up right now
    headline = { kind: 'card', title: `Syncing ${entries(pending)}`, body: EXPLAIN };
  } else {
    const when = sync.lastSyncedAt === null ? null : syncedWhen(sync.lastSyncedAt, now);
    headline = { kind: 'card', title: 'Everything is synced', body: when ? `Last synced ${when}. ${EXPLAIN}` : EXPLAIN };
  }

  return { headline, server: serverRow, data: dataRow, memoryOnly: pending > 0 && !sync.storedOnDevice };
}

/** The Connection row's subtitle on Settings (ST-Settings: "Everything synced"). */
export function connectionSummary(sync: Pick<SyncStatus, 'state' | 'pendingCount' | 'needsAttention'>): string {
  const n = sync.pendingCount;
  // PROPOSED: the design draws only the synced state
  if (!n) return sync.state === 'offline' ? 'Offline · nothing waiting to sync' : 'Everything synced';
  if (sync.state === 'offline' || sync.state === 'error' || sync.needsAttention) return `${entries(n)} waiting to sync`;
  return `Syncing ${entries(n)}`;
}
