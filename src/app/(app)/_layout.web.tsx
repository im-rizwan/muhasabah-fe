import { Redirect, Stack } from 'expo-router';
import { WebShell } from '@/components/web/WebShell';
import { rememberReturnTo } from '@/features/web/return-to';
import { ReadingOffer } from '@/features/quran/ui/ReadingOffer';
import { useGate } from '@/features/key/home';
import { ReminderSync } from '@/features/reminders/ReminderSync';
import { useAuthStore } from '@/store/auth';
import { useSyncEngine } from '@/sync';
import { useTheme } from '@/theme';

/**
 * The web's signed-in layout: the same guard and sync as the phone's
 * (_layout.tsx), inside the web frame (side menu, rail, or the floating tab bar).
 * Pages swap in place under the menu; the web has no push animation.
 */
export const unstable_settings = { initialRouteName: '(tabs)' };

export { SignedInErrorBoundary as ErrorBoundary } from '@/features/shared/ScreenError';

export default function SignedInLayout() {
  const theme = useTheme();
  const status = useAuthStore((s) => s.status);
  const userId = useAuthStore((s) => (s.status === 'signedIn' ? s.user?.id : null));
  useSyncEngine(userId);
  const gate = useGate();
  if (status === 'booting') {
    // A reload or a shared link: come back to this page once the session is checked
    if (typeof window !== 'undefined') rememberReturnTo(window.location.pathname + window.location.search);
    return <Redirect href="/" />;
  }
  if (status === 'signedOut') return <Redirect href="/sign-in" />;
  // Their entries aren't open on this device (any more)
  if (gate) return <Redirect href={gate} />;
  return (
    <>
      <WebShell>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.canvas }, animation: 'none' }} />
      </WebShell>
      {/* A website reminds nobody, but how their phones do it is set here too */}
      <ReminderSync />
      {/* What was read and not answered about yet: the browser's own Back, or the page was closed */}
      <ReadingOffer />
    </>
  );
}
