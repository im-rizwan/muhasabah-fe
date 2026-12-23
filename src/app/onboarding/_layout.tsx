import { Redirect, Stack, usePathname } from 'expo-router';
import { UNLOCK_HREF, useGate } from '@/features/key/home';
import { rememberReturnTo } from '@/features/web/return-to';
import { useAuthStore } from '@/store/auth';
import { useTheme } from '@/theme';

/** Onboarding needs a session (it starts right after the email is confirmed). */
export default function OnboardingLayout() {
  const theme = useTheme();
  const pathname = usePathname();
  const status = useAuthStore((s) => s.status);
  const gate = useGate();
  // Reloaded in a browser: Opening reads the session, and brings back someone already past the steps it needs
  if (status === 'booting') {
    rememberReturnTo(pathname);
    return <Redirect href="/" />;
  }
  if (status === 'signedOut') return <Redirect href="/sign-in" />;
  if (gate === UNLOCK_HREF) return <Redirect href={gate} />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.canvas } }} />;
}
