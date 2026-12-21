import { Stack, useFocusEffect, useNavigation } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';
import { usesSystemGlass } from '@/theme/system-glass';
import { useTabBarInset } from './tab-bar-inset';
import { useToastAnchorOnFocus } from './toast-anchor';

/**
 * The stack inside each tab: the tab's index plus its section screens
 * (e.g. worship/salah), which keep the tab bar. Focused flows (logging,
 * writing, settings) live outside the tabs, under (app), so it hides there.
 *
 * Under Apple's own tab bar (iOS 26+, SystemTabs) the tab's safe area includes
 * the bar, so a safe-area provider here gives every screen in the tab an inset
 * that clears it, and toasts are anchored above it from here. The system tab
 * bar mounts every tab at launch, so each tab waits for its first visit, as
 * the capsule's tabs do: no tab loads its data before it is opened.
 */
export function TabStack() {
  if (!usesSystemGlass()) return <TabStackScreens />;
  return (
    <OnceVisited>
      <SafeAreaProvider>
        <SystemTabToastAnchor />
        <TabStackScreens />
      </SafeAreaProvider>
    </OnceVisited>
  );
}

/** Renders its children from the tab's first visit on (React Navigation's `lazy`). */
function OnceVisited({ children }: { children: ReactNode }) {
  const navigation = useNavigation();
  const [visited, setVisited] = useState(() => navigation.isFocused());
  useFocusEffect(
    useCallback(() => {
      setVisited(true);
    }, [])
  );
  return visited ? children : null;
}

function TabStackScreens() {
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

/** Toasts sit just above Apple's tab bar while this tab is open. */
function SystemTabToastAnchor() {
  useToastAnchorOnFocus(useTabBarInset().toastBottom);
  return null;
}
