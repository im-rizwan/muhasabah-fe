import { Redirect, Stack } from 'expo-router';
import { useGate } from '@/features/key/home';
import { PauseSync } from '@/features/pause/PauseSync';
import { ReadingOffer } from '@/features/quran/ui/ReadingOffer';
import { ReminderSync } from '@/features/reminders/ReminderSync';
import { useAuthStore } from '@/store/auth';
import { useSyncEngine } from '@/sync';
import { useTheme } from '@/theme';

/**
 * Under a deep link (e.g. /account) the tabs sit beneath, so Back has
 * somewhere to go.
 */
export const unstable_settings = { initialRouteName: '(tabs)' };

/** A signed-in screen that throws offers Try again and Go to Today (features/shared/ScreenError.tsx). */
export { SignedInErrorBoundary as ErrorBoundary } from '@/features/shared/ScreenError';

/**
 * Everything behind sign-in: the tabs, and focused flows (account, logging
 * and writing screens) pushed over them without the tab bar. Signing out (or
 * the session ending at launch) lands on Sign in.
 */
export default function SignedInLayout() {
  const theme = useTheme();
  const status = useAuthStore((s) => s.status);
  const userId = useAuthStore((s) => (s.status === 'signedIn' ? s.user?.id : null));
  // Sends writes saved on this device, in order, while this person is signed in
  useSyncEngine(userId);
  const gate = useGate();
  if (status === 'booting') return <Redirect href="/" />;
  if (status === 'signedOut') return <Redirect href="/sign-in" />;
  // Their entries aren't open on this device (any more)
  if (gate) return <Redirect href={gate} />;
  return (
    <>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.colors.canvas },
          animation: theme.reduceMotion ? 'fade' : 'default',
        }}
      />
      {/* Plans the phone's reminders and takes the answers given on them */}
      <ReminderSync />
      {/* Tells the phone before which apps to pause; off until someone turns it on */}
      <PauseSync />
      {/* What was read and not answered about yet: the reader was left another way, or the app was closed */}
      <ReadingOffer />
    </>
  );
}
