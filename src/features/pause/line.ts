import { native } from '../../../modules/pause';
import { usePauseSettings } from './settings';
import { FEATURE_LINE, FEATURE_LINE_IPHONE } from './words';

/** The row's line in Settings. Names no app: someone may be looking over their shoulder. */
export function usePauseLine(): string {
  const { on, apps } = usePauseSettings((s) => s.settings);
  if (!on) return native ? FEATURE_LINE : FEATURE_LINE_IPHONE;
  // Which apps, on an iPhone only Apple knows
  if (!native) return 'On';
  const n = Object.keys(apps).length;
  return `On, for ${n === 1 ? 'one app' : `${n} apps`}`;
}
