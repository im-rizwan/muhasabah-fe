import { useEffect } from 'react';
import { AppState } from 'react-native';
import { native } from '../../../modules/pause';
import { planFrom, type PrayerKnown } from './plan';
import { usePauseSettings } from './settings';

/** Hands the phone's own part everything it shows and goes by, again after each change. Draws nothing. */
export function Tell({ prayers }: { prayers: PrayerKnown | null }) {
  const settings = usePauseSettings((s) => s.settings);
  useEffect(() => {
    // Every opening of the app starts it again, should the phone have stopped it
    const tell = () => void native?.setPlan(JSON.stringify(planFrom(settings, prayers))).catch(() => undefined);
    tell();
    const sub = AppState.addEventListener('change', (state) => state === 'active' && tell());
    return () => sub.remove();
  }, [settings, prayers]);
  return null;
}
