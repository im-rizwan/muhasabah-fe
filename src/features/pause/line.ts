import { shortDay } from '@/features/routine/words';
import { today } from '@/features/shared/dates';
import { native } from '../../../modules/pause';
import { shortcut } from '../../../modules/pause/iphone';
import { CHOSEN } from './iphone';
import { isOver, isToCome } from './season';
import { usePauseSettings } from './settings';

/** The row's line in Settings. Names no app: someone may be looking over their shoulder. */
export function usePauseLine(): string {
  const { on, apps, season } = usePauseSettings((s) => s.settings);
  const n = Object.keys(apps).length;
  const day = today();
  if (on && n && season && isToCome({ season }, day)) return `From ${shortDay(season.from, day)}`;
  // Which apps, only their Shortcuts know
  if (shortcut) return on && !isOver({ season }, day) ? 'On' : 'Off';
  if (CHOSEN in apps) return on && !isOver({ season }, day) ? 'On' : 'Off';
  // Says what is behind it to someone who never opened it
  if (!n) return native ? 'Off. See how long you use your phone' : 'Off';
  return on && !isOver({ season }, day) ? `On, before ${n === 1 ? 'one app' : `${n} apps`}` : 'Off';
}
