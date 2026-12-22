import { Redirect, Stack, usePathname } from 'expo-router';
import { rememberReturnTo } from '@/features/web/return-to';
import { useAuthStore } from '@/store/auth';
import { useTheme } from '@/theme';

/** Onboarding needs a session (it starts right after the email is confirmed). */
export default function OnboardingLayout() {
  const theme = useTheme();
  const pathname = usePathname();
  const status = useAuthStore((s) => s.status);
  // Reloaded in a browser: Opening reads the session, and brings back someone already past the steps it needs
  if (status === 'booting') {
    rememberReturnTo(pathname);
    return <Redirect href="/" />;
  }
  if (status === 'signedOut') return <Redirect href="/sign-in" />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.canvas } }} />;
}
