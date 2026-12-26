import { useEffect } from 'react';
import { QiblaScreen } from '@/features/qibla/ui/QiblaScreen';
import { useAuthStore } from '@/store/auth';

/**
 * The Qibla without an account (/open/qibla): from Sign in, and straight from
 * the app's icon. It waits for no session and no server. Where the app starts
 * here, the session is looked at meanwhile, so someone signed in has their
 * saved city to go by when the phone can't say where it is.
 */
export default function OpenQibla() {
  useEffect(() => {
    if (useAuthStore.getState().status === 'booting') void useAuthStore.getState().boot();
  }, []);
  return <QiblaScreen out="/" />;
}
