import type { Day } from '@/features/shared/dates';
import { inSeason } from './season';
import type { PauseSettings } from './settings';

/** A day's limit for an app, in minutes. */
export const LIMITS = [15, 30, 45, 60, 90, 120, 180] as const;

/** A limit worth trying for an app open this long on a usual day: about a third less, and never a harsh cut. Null under the smallest. */
export const limitToTry = (average: number): number | null => LIMITS.findLast((n) => n <= average * 0.7) ?? null;

/** How long a change that loosens a limit waits, and how long the pause waits before it opens an app that is over its limit (PauseActivity.kt). */
export const SLOW_SECONDS = 60;

type Limited = Pick<PauseSettings, 'on' | 'apps' | 'limits' | 'season'>;

/** The limits that hold on a day: of chosen apps, while it's switched on and in its season. `day` null: whatever the season. */
export function limitsOf({ on, apps, limits, season }: Limited, day: Day | null): Record<string, number> {
  return on && (!day || inSeason({ season }, day)) ? Object.fromEntries(Object.entries(limits).filter(([id, minutes]) => minutes > 0 && id in apps)) : {};
}

/** Whether a change gives more time than someone allowed themselves. Less time, or a first limit, is at once. */
export function loosens(before: Limited, after: Limited, today: Day): boolean {
  const then = limitsOf(after, today);
  return Object.entries(limitsOf(before, today)).some(([id, minutes]) => !(id in then) || then[id]! > minutes);
}
