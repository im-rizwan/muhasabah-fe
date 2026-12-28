import { useRef } from 'react';
import { Notice } from '@/components/ui/Notice';
import { isApiError } from '@/api/errors';
import { isWakingError, WAKING_COPY, WAKING_NOTICE } from '@/features/shared/server-waking';

/**
 * The app's one "couldn't load" panel (flows/00-start-here, drawn on RH-Error,
 * PT-Service-down and SV-Database-down): keep whatever is already on screen and
 * put one neutral Notice (icon alert) at the top of the content with Try again.
 * Never danger red, because nothing is lost.
 */
export const LOAD_ERROR_COPY = {
  /** "Couldn’t load today", "Couldn’t load prayer times", "Couldn’t load these dates" (RH-Error). */
  title: (what: string) => `Couldn’t load ${what}`,
  /** The design's words (RH-Error; Today and Prayer times use the same). */
  failed: 'Your entries are safe. This is only about showing them here.',
  /** PROPOSED (no drawn state): no connection, in the same voice. Logging still works offline. */
  offline: 'Check your connection and try again. Anything you log still saves on this device.',
  /** The server asleep and still starting (features/shared/server-waking.tsx): calm, never an error. */
  waking: `${WAKING_NOTICE.body} Anything you log still saves on this device.`,
  action: 'Try again',
} as const;

/**
 * PROPOSED: the subject for a caller that doesn't name one yet ("Couldn’t load
 * this"). Every caller should pass `what` ("your profile", "your lists", ...).
 */
const DEFAULT_WHAT = 'this';

export type LoadErrorKind = 'failed' | 'offline' | 'waking';

/** Which of the three the panel shows: the server still waking, no connection, or anything else. */
export function loadErrorKind(error: unknown, offline = false): LoadErrorKind {
  if (isWakingError(error)) return 'waking';
  if (offline || (isApiError(error) && error.isNetwork)) return 'offline';
  return 'failed';
}

/** What a note over a page says about it, shorter: the entries are safe either way. */
export function loadErrorNote(what: string, error: unknown, offline = false): { icon: 'alert' | 'clock'; title: string; words: string; action: string } {
  const kind = loadErrorKind(error, offline);
  const { action, title } = LOAD_ERROR_COPY;
  if (kind === 'waking') return { icon: 'clock', title: WAKING_NOTICE.title, words: WAKING_COPY.body, action };
  return { icon: 'alert', title: title(what), words: kind === 'offline' ? 'Check your connection. Logging still works.' : 'Your entries are safe.', action };
}

export interface LoadErrorProps {
  /** What couldn't load, after "Couldn’t load": "today", "prayer times", "these dates". */
  what?: string;
  /** The query's error (null while a paused query waits for the connection). */
  error: unknown;
  /** The query is paused offline: it never errors, so the caller says so here. */
  offline?: boolean;
  onRetry: () => void;
}

/**
 * Something couldn't load. A server fault and no connection both read
 * "Couldn’t load <what>", neutral with the alert icon. A server still waking
 * says so calmly with the clock, as Connection and sign in do: it isn't a fault.
 */
export function LoadError({ what = DEFAULT_WHAT, error, offline = false, onRetry }: LoadErrorProps) {
  const kind = loadErrorKind(error, offline);
  if (kind === 'waking') {
    return (
      <Notice tone="neutral" icon="clock" title={WAKING_NOTICE.title} actionLabel={LOAD_ERROR_COPY.action} onAction={onRetry}>
        {LOAD_ERROR_COPY.waking}
      </Notice>
    );
  }
  return (
    <Notice tone="neutral" icon="alert" title={LOAD_ERROR_COPY.title(what)} actionLabel={LOAD_ERROR_COPY.action} onAction={onRetry}>
      {kind === 'offline' ? LOAD_ERROR_COPY.offline : LOAD_ERROR_COPY.failed}
    </Notice>
  );
}

/**
 * The error to show while the panel stays up. Fetching a query that has no
 * data again (Try again) clears its error until the fetch ends; the panel's
 * words shouldn't change under the person meanwhile.
 */
export function useHeldError(error: unknown, showing: boolean): unknown {
  const last = useRef<unknown>(null);
  if (!showing) last.current = null;
  else if (error) last.current = error;
  return showing ? (error ?? last.current) : null;
}
