import { Redirect, Stack } from 'expo-router';
import { useAuthStore } from '@/store/auth';
import { useTheme } from '@/theme';

/** Onboarding needs a session (it starts right after the email is confirmed). */
export default function OnboardingLayout() {
  const theme = useTheme();
  const status = useAuthStore((s) => s.status);
  if (status === 'signedOut') return <Redirect href="/sign-in" />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.canvas } }} />;
}
