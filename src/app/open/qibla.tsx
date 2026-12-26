import { QiblaScreen } from '@/features/qibla/ui/QiblaScreen';

/**
 * The Qibla without an account (/open/qibla): from Sign in, and straight from
 * the app's icon. It waits for no session and no server.
 */
export default function OpenQibla() {
  return <QiblaScreen out="/" />;
}
