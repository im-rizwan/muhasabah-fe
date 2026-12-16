import { Redirect, Stack } from 'expo-router';
import { useAuthStore } from '@/store/auth';
import { useTheme } from '@/theme';

/** Everything behind sign-in. Signing out (or the session ending at launch) lands on Sign in. */
export default function SignedInLayout() {
  const theme = useTheme();
  const status = useAuthStore((s) => s.status);
  if (status === 'booting') return <Redirect href="/" />;
  if (status === 'signedOut') return <Redirect href="/sign-in" />;
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.colors.canvas },
        animation: theme.reduceMotion ? 'fade' : 'default',
      }}
    />
  );
}
