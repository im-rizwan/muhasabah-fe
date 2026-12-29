import { useEffect } from 'react';
import { AppState } from 'react-native';
import { native } from '../../../modules/pause';
import { apple, shortcut } from '../../../modules/pause/iphone';
import { applePlanFrom } from './iphone';
import { planFrom, type PrayerKnown } from './plan';
import { usePauseSettings } from './settings';
import { shortcutPlanFrom } from './shortcut';

/** Hands the phone's own part everything it shows and goes by, again after each change. Draws nothing. */
export function Tell({ known }: { known: PrayerKnown | null }) {
  const settings = usePauseSettings((s) => s.settings);
  useEffect(() => {
    // Every opening of the app starts it again, should the phone have stopped it
    const tell = () => {
      void native?.setPlan(JSON.stringify(planFrom(settings, known))).catch(() => undefined);
      void apple?.setPlan(JSON.stringify(applePlanFrom(settings, known))).catch(() => undefined);
      void shortcut?.setShortcut(JSON.stringify(shortcutPlanFrom(settings, known))).catch(() => undefined);
    };
    tell();
    const sub = AppState.addEventListener('change', (state) => state === 'active' && tell());
    return () => sub.remove();
  }, [settings, known]);
  return null;
}
