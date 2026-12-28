import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { apple, shortcut } from '../../../modules/pause/iphone';
import { native, type PauseStatus, type PhoneApp, type UseDay } from '../../../modules/pause';

/** Android, or an iPhone from iOS 26 on (docs/PAUSE.md, "The iPhone"). */
export const canPause = native !== null || apple !== null || shortcut !== null;

/** As far back as Android keeps openings one by one. */
const DAYS = 7;

export interface PhoneKnows {
  status: PauseStatus;
  days: UseDay[];
  apps: PhoneApp[];
}

/** Asked again on every return to the page: the person may just have been in the phone's settings. */
export function usePhone(): { knows: PhoneKnows | null; refresh: () => void } {
  const [knows, setKnows] = useState<PhoneKnows | null>(null);
  const refresh = useCallback(() => {
    if (!native) return;
    void Promise.all([native.status(), native.use(DAYS), native.apps()]).then(
      ([status, days, apps]) => setKnows({ status, days: JSON.parse(days) as UseDay[], apps: JSON.parse(apps) as PhoneApp[] }),
      () => undefined
    );
  }, []);
  useFocusEffect(refresh);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => state === 'active' && refresh());
    return () => sub.remove();
  }, [refresh]);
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
