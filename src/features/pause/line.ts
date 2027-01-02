import { native } from '../../../modules/pause';
import { canPause } from './phone';
import { usePauseSettings } from './settings';
import { FEATURE_LINE, FEATURE_LINE_OLDER } from './words';

/** Its line where nothing of theirs is said. */
export const featureLine = canPause ? FEATURE_LINE : FEATURE_LINE_OLDER;

/** The row's line in Settings. Names no app: someone may be looking over their shoulder. */
export function usePauseLine(): string {
  const { on, apps } = usePauseSettings((s) => s.settings);
  if (!on) return featureLine;
  // On an iPhone it can be a group of apps, or a website
  if (!native) return 'On';
  const n = Object.keys(apps).length;
  return `On, for ${n === 1 ? 'one app' : `${n} apps`}`;
}
