import type { PauseSettings } from './settings';

/** What happens when an app is opened: a page asks first, or it opens until this many minutes a day are used. */
export type Rule = 'ask' | number;

export const LIMITS = [15, 30, 45, 60, 120] as const;
export const USUAL_LIMIT = 30;

type Ruled = Pick<PauseSettings, 'on' | 'apps' | 'limits'>;

/** Null: it opens as usual. After "Turn all off" nothing has a rule, though the choices are remembered. */
export const ruleOf = ({ on, apps, limits }: Ruled, id: string): Rule | null => (on && id in apps ? limits[id] || 'ask' : null);

/** The choices with one of them changed. After "Turn all off", the first one chosen starts anew: the old ones don't come back with it. */
export function withRule({ on, apps, limits }: Ruled, id: string, name: string, rule: Rule | null): Ruled {
  const { [id]: _app, ...otherApps } = on ? apps : {};
  const { [id]: _limit, ...otherLimits } = on ? limits : {};
  if (rule === null) return { on: Object.keys(otherApps).length > 0, apps: otherApps, limits: otherLimits };
  return { on: true, apps: { ...otherApps, [id]: name }, limits: rule === 'ask' ? otherLimits : { ...otherLimits, [id]: rule } };
}

/** "30 minutes", "1 hour", "2 hours", "1 hour 30 minutes": for a time they chose. */
export function longTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const words = [h && (h === 1 ? '1 hour' : `${h} hours`), m && (m === 1 ? '1 minute' : `${m} minutes`)].filter(Boolean);
  return words.join(' ') || '0 minutes';
}

export const ruleWords = (rule: Rule): string => (rule === 'ask' ? 'Asks you first' : `Closes after ${longTime(rule)} a day`);
