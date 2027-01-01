import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { apple, shortcut } from '../../../modules/pause/iphone';
import { goesOn } from './shortcut';
import { usePauseSettings } from './settings';
import { native, type PauseStatus, type PhoneApp, type UseDay } from '../../../modules/pause';

/** Android, or an iPhone in a build that Apple approved (docs/PAUSE.md, "The iPhone"). */
export const canPause = native !== null || apple !== null;

/** Whether this has a place in the app: also for someone whose automation in Shortcuts still asks them, where nothing else can. */
export function useCanPause(): boolean {
  const older = usePauseSettings((s) => goesOn(s.settings));
  return canPause || (shortcut !== null && older);
}

/** As far back as Android keeps openings one by one. */
export const DAYS = 7;
/** Our part on the phone starts beside the app: asked again once it had time to. */
const SETTLES_MS = 1500;

export interface PhoneKnows {
  status: PauseStatus;
  /** The oldest first; the last one is today. */
  days: UseDay[];
  apps: PhoneApp[];
  /** Asked for the second time since they came: what is wrong now is really wrong. */
  settled: boolean;
}

const ask = (settled: boolean): Promise<PhoneKnows> =>
  Promise.all([native!.status(), native!.use(DAYS), native!.apps()]).then(([status, days, apps]) => ({ status, days: JSON.parse(days) as UseDay[], apps: JSON.parse(apps) as PhoneApp[], settled }));

/** Asked again on every return to the page: the person may just have been in the phone's settings, or in one of their apps. */
export function usePhone(): { knows: PhoneKnows | null; refresh: () => void } {
  const [knows, setKnows] = useState<PhoneKnows | null>(null);
  const [asked, setAsked] = useState(0);
  const refresh = useCallback(() => setAsked((n) => n + 1), []);
  useFocusEffect(refresh);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => state === 'active' && refresh());
    return () => sub.remove();
  }, [refresh]);
  useEffect(() => {
    if (!native || !asked) return;
    let here = true;
    const tell = (next: PhoneKnows) => here && setKnows((had) => ({ ...next, settled: next.settled || !!had?.settled }));
    void ask(false).then(tell, () => undefined);
    const again = setTimeout(() => void ask(true).then(tell, () => undefined), SETTLES_MS);
    return () => {
      here = false;
      clearTimeout(again);
    };
  }, [asked]);
  return { knows, refresh };
}

/** The pictures of these apps, as the phone draws them. */
export function useIcons(ids: readonly string[]): Record<string, string> {
  const [icons, setIcons] = useState<Record<string, string>>({});
  const wanted = ids.filter((id) => !(id in icons)).join(' ');
  useEffect(() => {
    if (!wanted || !native) return;
    let here = true;
    void native.icons(wanted.split(' ')).then((more) => here && setIcons((have) => ({ ...have, ...more })), () => undefined);
    return () => {
      here = false;
    };
  }, [wanted]);
  return icons;
}
