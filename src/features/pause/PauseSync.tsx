import { router } from 'expo-router';
import { useEffect } from 'react';
import { Linking } from 'react-native';

import { PAUSE_HREF } from '@/features/navigation';
import { whenForgotten } from '@/services/personal';
import { useAuthStore } from '@/store/auth';
import { native } from '../../../modules/pause';
import { apple, shortcut } from '../../../modules/pause/iphone';
import { useKnown } from './known';
import { canPause } from './phone';
import { Tell } from './Tell';
import { usePauseSettings } from './settings';

/** The standing notification opens this address, and "Change or turn off this limit" the same one with the app's name. */
const HERE = `muhasabah://${PAUSE_HREF}`;
let followed = false;

/** With the app closed, the check of who is signed in ends on Today: from there it goes on to where the press meant. */
async function follow(): Promise<void> {
  if (followed) return;
  followed = true;
  const [page, app] = ((await Linking.getInitialURL().catch(() => null)) ?? '').split('?app=');
  if (page === HERE) router.navigate(app ? { pathname: PAUSE_HREF, params: { app: decodeURIComponent(app) } } : PAUSE_HREF);
}

/** The phone's own part stops, and forgets the plan and what it counted. */
function clearPhone(): void {
  void native?.clear().catch(() => undefined);
  void (apple ?? shortcut)?.clear().catch(() => undefined);
}
whenForgotten(clearPhone);

/** Nobody is signed in, whichever way that came: nothing asks. Asked in the root layout, which is always there. */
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
  // Someone's prayers are only looked at for those who turned it on
  return on ? <Knowing user={user} /> : <Tell known={null} />;
}

function Knowing({ user }: { user: Parameters<typeof useKnown>[0] }) {
  return <Tell known={useKnown(user)} />;
}
