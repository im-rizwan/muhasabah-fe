import { router } from 'expo-router';
import { useEffect } from 'react';
import { Linking } from 'react-native';

import { PAUSE_HREF } from '@/features/navigation';
import { whenForgotten } from '@/services/personal';
import { useAuthStore } from '@/store/auth';
import { native } from '../../../modules/pause';
import { apple, shortcut } from '../../../modules/pause/iphone';
import { useKnown } from './known';
import { NOTHING_KNOWN } from './plan';
import { canPause } from './phone';
import { Tell } from './Tell';
import { usePauseSettings } from './settings';

/** The standing notification opens this address. */
const FROM_NOTIFICATION = `muhasabah://${PAUSE_HREF}`;
let followed = false;

/** With the app closed, the check of who is signed in ends on Today: from there it goes on to where the notification meant. */
async function follow(): Promise<void> {
  if (followed) return;
  followed = true;
  if ((await Linking.getInitialURL().catch(() => null)) === FROM_NOTIFICATION) router.navigate(PAUSE_HREF);
}

/** The phone's own part stops, and forgets the plan and what it counted. */
function clearPhone(): void {
  void native?.clear().catch(() => undefined);
  void (apple ?? shortcut)?.clear().catch(() => undefined);
}
whenForgotten(clearPhone);

/** Nobody is signed in, whichever way that came: no pause comes. Asked in the root layout, which is always there. */
export function useNoPauseSignedOut(): void {
  const out = useAuthStore((s) => s.status === 'signedOut');
  useEffect(() => {
    if (!out) return;
    clearPhone();
    usePauseSettings.getState().load(null);
  }, [out]);
}

/**
 * Tells the phone's own part what was chosen, while someone is signed in.
 * Nothing here reads or writes an entry, and
 * nothing is sent. Draws nothing.
 */
export function PauseSync() {
  const user = useAuthStore((s) => (s.status === 'signedIn' ? s.user : null));
  const userId = user?.id ?? null;
  const loaded = usePauseSettings((s) => s.userId === userId);
  const on = usePauseSettings((s) => s.settings.on);
  useEffect(() => usePauseSettings.getState().load(userId), [userId]);
  useEffect(() => {
    if (native && userId) void follow();
  }, [userId]);
  if (!canPause || !user || !loaded) return null;
  // Someone's prayers and routine are only looked at for those who turned it on
  return on ? <Knowing user={user} /> : <Tell known={NOTHING_KNOWN} />;
}

function Knowing({ user }: { user: Parameters<typeof useKnown>[0] }) {
  return <Tell known={useKnown(user)} />;
}
