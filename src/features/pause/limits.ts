import type { PauseSettings } from './settings';

/** A day's limit for an app, in minutes. */
export const LIMITS = [15, 30, 45, 60, 90, 120, 180] as const;

/** How long a change that loosens a limit waits, and how long the pause waits before it opens an app that is over its limit (PauseActivity.kt). */
export const SLOW_SECONDS = 60;

type Limited = Pick<PauseSettings, 'on' | 'apps' | 'limits'>;

/** The limits that hold now: of chosen apps, while it's switched on. */
export function limitsOf({ on, apps, limits }: Limited): Record<string, number> {
  return on ? Object.fromEntries(Object.entries(limits).filter(([id, minutes]) => minutes > 0 && id in apps)) : {};
}

/** Whether a change gives more time than someone allowed themselves. Less time, or a first limit, is at once. */
export function loosens(before: Limited, after: Limited): boolean {
  const then = limitsOf(after);
  return Object.entries(limitsOf(before)).some(([id, minutes]) => !(id in then) || then[id]! > minutes);
}
