import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** Codes last 10 minutes (2-patterns.md, flows.md). */
export const CODE_LIFETIME_MS = 10 * 60 * 1000;
/**
 * The app waits 60 s before offering "Send a new code".
 * TODO(api-issue-42): the server has no resend cooldown, so this is client-side only.
 */
export const RESEND_COOLDOWN_MS = 60 * 1000;

const TICK_MS = 1000;

/** Re-renders every second while `active`, and when the app returns to the foreground. */
export function useNow(active = true): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setNow(Date.now()));
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [active]);
  return now;
}

export interface CodeTimer {
  /** When the latest code was sent. */
  sentAt: number;
  /** Call after sending a new code. */
  markSent: () => void;
  /** Seconds before "Send a new code" is offered; 0 when it can be. */
  resendIn: number;
  /** The latest code is older than 10 minutes. */
  expired: boolean;
}

/** Timing for one code: its 10-minute life and the 60-second resend wait. */
export function useCodeTimer(initialSentAt: number = Date.now()): CodeTimer {
  const [sentAt, setSentAt] = useState(initialSentAt);
  const now = useNow();
  const markSent = useCallback(() => setSentAt(Date.now()), []);
  return {
    sentAt,
    markSent,
    resendIn: Math.max(0, Math.ceil((sentAt + RESEND_COOLDOWN_MS - now) / 1000)),
    expired: now - sentAt >= CODE_LIFETIME_MS,
  };
}

/** Counts down to a moment (e.g. the end of a 429 window); null when there is none. */
export function useWaitUntil(until: number | null): { minutes: number; over: boolean } {
  const now = useNow(until !== null);
  if (until === null) return { minutes: 0, over: true };
  const ms = Math.max(0, until - now);
  // `now` may be a tick old, which would make 5 minutes 6 for a moment
  return { minutes: Math.max(1, Math.ceil((ms - TICK_MS) / 60000)), over: ms === 0 };
}

/** "0:42", as in "You can send a new code in 0:42". */
export function formatSeconds(total: number): string {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** "12 minutes" / "1 minute". */
export function minutesPhrase(minutes: number): string {
  // A few limits are for a whole day
  if (minutes > 90) return `${Math.ceil(minutes / 60)} hours`;
  return `${minutes} minute${minutes === 1 ? '' : 's'}`;
}
