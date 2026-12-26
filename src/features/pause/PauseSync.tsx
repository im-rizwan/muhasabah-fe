import { router } from 'expo-router';
import { useEffect } from 'react';
import { AppState, Linking } from 'react-native';

import { PAUSE_HREF } from '@/features/navigation';
import { useAuthStore } from '@/store/auth';
import { native } from '../../../modules/pause';
import { planFrom } from './plan';
import { forgetSettings, usePauseSettings } from './settings';

/** The standing notification opens this address. */
const FROM_NOTIFICATION = `muhasabah://${PAUSE_HREF}`;
let followed = false;

/** With the app closed, the check of who is signed in ends on Today: from there it goes on to where the notification meant. */
async function follow(): Promise<void> {
  if (followed) return;
  followed = true;
  if ((await Linking.getInitialURL().catch(() => null)) === FROM_NOTIFICATION) router.navigate(PAUSE_HREF);
}

/**
 * Tells the phone's own part what was chosen, while someone is signed in, and
 * makes it forget when they leave. Nothing here reads or writes an entry, and
 * nothing is sent. Draws nothing.
 */
export function PauseSync() {
  const userId = useAuthStore((s) => (s.status === 'signedIn' ? (s.user?.id ?? null) : null));
  const loaded = usePauseSettings((s) => s.userId === userId);
  const settings = usePauseSettings((s) => s.settings);
  useEffect(() => usePauseSettings.getState().load(userId), [userId]);
  useEffect(() => {
    if (native && userId) void follow();
  }, [userId]);
  useEffect(() => {
    if (!native || !userId || !loaded) return;
    // Every opening of the app starts it again, should the phone have stopped it
    const tell = () => void native?.setPlan(JSON.stringify(planFrom(settings))).catch(() => undefined);
    tell();
    const sub = AppState.addEventListener('change', (state) => state === 'active' && tell());
    return () => sub.remove();
  }, [userId, loaded, settings]);
  useEffect(
    () => () => {
      const { status, lastEmail } = useAuthStore.getState();
      if (!userId || status !== 'signedOut') return;
      void native?.clear().catch(() => undefined);
      if (lastEmail === null) forgetSettings(userId);
    },
    [userId]
  );
  return null;
}
