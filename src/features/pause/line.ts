import { shortDay } from '@/features/routine/words';
import { today } from '@/features/shared/dates';
import { CHOSEN } from './iphone';
import { isOver, isToCome } from './season';
import { usePauseSettings } from './settings';

/** The row's line in Settings. Names no app: someone may be looking over their shoulder. */
export function usePauseLine(): string {
  const { on, apps, season } = usePauseSettings((s) => s.settings);
  const n = Object.keys(apps).length;
  const day = today();
  if (on && n && season && isToCome({ season }, day)) return `From ${shortDay(season.from, day)}`;
  if (CHOSEN in apps) return on && !isOver({ season }, day) ? 'On' : 'Off';
  return on && n && !isOver({ season }, day) ? `On, before ${n === 1 ? 'one app' : `${n} apps`}` : 'Off';
}
