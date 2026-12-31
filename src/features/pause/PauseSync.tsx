import { router } from 'expo-router';
import { useEffect } from 'react';
import { AppState, Linking } from 'react-native';

import { PAUSE_HREF } from '@/features/navigation';
import { whenForgotten } from '@/services/personal';
import { useAuthStore } from '@/store/auth';
import { native } from '../../../modules/pause';
import { apple, shortcut } from '../../../modules/pause/iphone';
import { useKnown } from './known';
import { canPause } from './phone';
import { Tell } from './Tell';
import { usePauseSettings } from './settings';

/** The standing notification opens this address, and so does "Change or turn off this limit". On an iPhone that only opens the app. */
const HERE = `muhasabah://${PAUSE_HREF}`;
let followed = false;
const phone = native ?? apple;
const asksForPage = async () => (await phone?.opened().catch(() => false)) ?? false;

/** With the app closed, the check of who is signed in ends on Today: from there it goes on to where the press meant. The address alone can get lost, so the phone's part is asked too. */
async function follow(): Promise<void> {
  if (followed) return;
  followed = true;
  const [address, opened] = await Promise.all([Linking.getInitialURL().catch(() => null), asksForPage()]);
  if (opened || address === HERE) router.navigate(PAUSE_HREF);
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
    if (!phone || !userId) return;
    void follow();
    // And where the phone didn't let it open from there, and they opened Muhasabah themselves
    const sub = AppState.addEventListener('change', (state) => state === 'active' && void asksForPage().then((yes) => yes && router.navigate(PAUSE_HREF)));
    return () => sub.remove();
  }, [userId]);
  if ((!canPause && !shortcut) || !user || !loaded) return null;
  // Someone's prayers are only looked at for those who turned it on
  return on ? <Knowing user={user} /> : <Tell known={null} />;
}

function Knowing({ user }: { user: Parameters<typeof useKnown>[0] }) {
  return <Tell known={useKnown(user)} />;
}
