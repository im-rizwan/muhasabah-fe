import { create } from 'zustand';

/**
 * The server sleeping and waking (flows/02-auth.md, Step 0).
 *
 * The API runs on a free Render instance: it goes to sleep after about 15
 * minutes without a request, and the first request after that waits up to a
 * minute while it starts. While it starts, Render either holds the request
 * until the server is up, or answers 502/503/504 from its own proxy (no JSON
 * from our API in the body). Neither is an error to show: the request is
 * given longer, a proxy answer is waited out with a /health ping and the
 * request is sent again, and screens say "Waking things up" meanwhile.
 *
 * This module only keeps the state; client.ts wires it into every request.
 */

/** Longer than this since the server last answered, it has probably gone to sleep (Render: ~15 min). */
export const COLD_AFTER_MS = 10 * 60_000;
/** A request to a sleeping server still unanswered after this shows "Waking things up" (flows: ~5 s). */
export const SLOW_AFTER_MS = 5_000;
/** How long a wake is waited out with pings before it counts as a real outage. */
export const WAKE_WINDOW_MS = 90_000;
/** Gap between /health pings while the proxy answers 502/503/504. */
export const WAKE_PING_GAP_MS = 3_000;
/** The shortest timeout a ping gets, even near the end of the window. */
const MIN_PING_TIMEOUT_MS = 10_000;
/** After a wake that never came, requests fail as usual for this long instead of waiting again. */
export const WAKE_COOLDOWN_MS = 2 * 60_000;

export interface ServerWakeState {
  /** True while a request is waiting on the server to start. Screens show "Waking things up". */
  waking: boolean;
}

/** `useServerWake((s) => s.waking)`. */
export const useServerWake = create<ServerWakeState>(() => ({ waking: false }));

/** What a /health ping found: up, still starting, or no answer at all (offline). */
export type PingResult = 'awake' | 'waking' | 'unreachable';
export type Ping = (timeoutMs: number) => Promise<PingResult>;

let lastAnswerAt: number | null = null;
const awakeListeners = new Set<() => void>();
let wakeFailedAt: number | null = null;
let wakeWait: Promise<boolean> | null = null;
/** Requests to a cold server that have been out longer than SLOW_AFTER_MS. */
const slow = new Set<symbol>();
const slowTimers = new Map<symbol, ReturnType<typeof setTimeout>>();

function update(): void {
  const waking = slow.size > 0 || wakeWait !== null;
  if (useServerWake.getState().waking !== waking) useServerWake.setState({ waking });
}

/** True when the server may be asleep: it hasn't answered this run, or not for COLD_AFTER_MS. */
export function isServerCold(now: number = Date.now()): boolean {
  return lastAnswerAt === null || now - lastAnswerAt > COLD_AFTER_MS;
}

/** The API answered (any status of its own): it is awake. */
export function noteServerAnswered(now: number = Date.now()): void {
  const wasCold = isServerCold(now);
  lastAnswerAt = now;
  wakeFailedAt = null;
  for (const timer of slowTimers.values()) clearTimeout(timer);
  slowTimers.clear();
  slow.clear();
  update();
  if (wasCold) for (const listener of awakeListeners) listener();
}

/**
 * Called when the server answers after it may have been asleep (the first
 * answer of a run, or the first after a long gap), so anything held back
 * meanwhile, like writes waiting out a 503, can go now. Returns the unsubscribe.
 */
export function onServerAwake(listener: () => void): () => void {
  awakeListeners.add(listener);
  return () => {
    awakeListeners.delete(listener);
  };
}

/**
 * Called as a request goes out. To a cold server, a request still out after
 * SLOW_AFTER_MS shows "Waking things up" until it, or any other, is answered.
 * Returns the function to call when the request ends (answered or not).
 */
export function watchRequest(): () => void {
  if (!isServerCold()) return () => undefined;
  const id = Symbol('request');
  const timer = setTimeout(() => {
    slowTimers.delete(id);
    slow.add(id);
    update();
  }, SLOW_AFTER_MS);
  slowTimers.set(id, timer);
  return () => {
    clearTimeout(timer);
    slowTimers.delete(id);
    if (slow.delete(id)) update();
  };
}

/**
 * Whether an answer of this kind should be waited out: the server may be
 * asleep and the last wake didn't just fail. Otherwise a 502/503/504 is a
 * real outage and goes the usual way (a retry later; writes stay queued).
 */
export function shouldWaitForWake(now: number = Date.now()): boolean {
  if (!isServerCold(now)) return false;
  return wakeFailedAt === null || now - wakeFailedAt > WAKE_COOLDOWN_MS;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Pings until the server answers, for up to WAKE_WINDOW_MS. One wait at a
 * time: every request that meets the proxy meanwhile shares it. Resolves true
 * once the server is up (the caller sends its request again), false when it
 * didn't wake in time or can't be reached.
 */
export function waitForWake(ping: Ping): Promise<boolean> {
  if (wakeWait) return wakeWait;
  const startedAt = Date.now();
  wakeWait = (async () => {
    for (;;) {
      const left = WAKE_WINDOW_MS - (Date.now() - startedAt);
      if (left <= 0) break;
      const result = await ping(Math.max(left, MIN_PING_TIMEOUT_MS)).catch((): PingResult => 'waking');
      if (result === 'awake' || !isServerCold()) return true;
      if (result === 'unreachable') break;
      await sleep(WAKE_PING_GAP_MS);
    }
    wakeFailedAt = Date.now();
    return false;
  })().finally(() => {
    wakeWait = null;
    update();
  });
  update();
  return wakeWait;
}

/** Tests only. */
export function __resetWakeForTests(options: { answeredAt?: number | null } = {}): void {
  for (const timer of slowTimers.values()) clearTimeout(timer);
  slowTimers.clear();
  slow.clear();
  lastAnswerAt = options.answeredAt === undefined ? null : options.answeredAt;
  wakeFailedAt = null;
  wakeWait = null;
  useServerWake.setState({ waking: false });
}
