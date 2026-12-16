import { Stack } from 'expo-router';
import { useTheme } from '@/theme';

/**
 * The stack inside each tab: the tab's index plus its section screens
 * (e.g. worship/salah), which keep the tab bar. Focused flows (logging,
 * writing, settings) live outside the tabs, under (app), so it hides there.
 */
export function TabStack() {
  const theme = useTheme();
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
