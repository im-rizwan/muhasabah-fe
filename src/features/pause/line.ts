import { usePauseSettings } from './settings';

/** The row's line in Settings. Names no app: someone may be looking over their shoulder. */
export function usePauseLine(): string {
  const { on, apps } = usePauseSettings((s) => s.settings);
  const n = Object.keys(apps).length;
  return on && n ? `On, before ${n === 1 ? 'one app' : `${n} apps`}` : 'Off';
}
