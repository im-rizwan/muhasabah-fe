import { router as labRouter } from 'expo-router';
import { requireOptionalNativeModule } from 'expo';
// The web's fake-data test copy, when the build asks for it (nothing on the phone or in the real web build)
import '@/web-demo/install';
// Keeps the web app's open tabs on one session (nothing on the phone)
import '@/features/web/quiet-address';
import '@/features/web/session-sync';
import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { AppState, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBarScrim } from '@/components/layout/StatusBarScrim';
import { warmUp } from '@/api/client';
import { queryClient } from '@/api/query-client';
import { ToastHost } from '@/components/ui/Toast';
import { SessionExpiredSheet } from '@/features/auth/SessionExpiredSheet';
import { RemovalSheet } from '@/features/key/RemovalSheet';
import { useNoPauseSignedOut } from '@/features/pause/PauseSync';
import { useNoRemindersSignedOut } from '@/features/reminders/ReminderSync';
import { watchKeep } from '@/ledger/here';
import { useIconShortcuts } from '@/features/quick/useIconShortcuts';
import { ServerWakingHost } from '@/features/shared/server-waking';
import { WebPageTitle } from '@/features/web/WebPageTitle';
import { fontAssets, ThemeProvider, useTheme } from '@/theme';
import { setSystemBarsDark } from '@/utils/system-bars';

/** A screen that throws shows a calm screen with Try again, never a red box (features/shared/ScreenError.tsx). */
export { RootErrorBoundary as ErrorBoundary } from '@/features/shared/ScreenError';

// Hold the splash (canvas-coloured, so there's no flash) until fonts load.
SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const ready = fontsLoaded || !!fontError;

  // The API sleeps when idle (free Render plan) and takes up to a minute to wake:
  // start waking it now, and whenever the app comes back, so it is up by the time it's needed
  // What a person logs goes up and comes in whenever it can
  useEffect(watchKeep, []);
  useNoRemindersSignedOut();
  useEffect(() => {
    const m = requireOptionalNativeModule<{ lab: string; screenTime: boolean; shortcut: boolean }>('MuhasabahPauseApple');
    console.log('LAB js', m?.lab, m?.screenTime, m?.shortcut);
    if (m?.lab.startsWith('page:')) setTimeout(() => labRouter.navigate(`/lab?w=${m.lab.slice(5)}` as never), 3000);
  }, []);
  useNoPauseSignedOut();
  useEffect(() => {
    warmUp();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') warmUp();
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <KeyboardProvider>
          <QueryClientProvider client={queryClient}>
            <ThemeProvider>
              <ThemedApp />
            </ThemeProvider>
          </QueryClientProvider>
        </KeyboardProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/** Everything that follows the theme: system colours, status bar, each screen's canvas and the global hosts. */
function ThemedApp() {
  const theme = useTheme();

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(theme.colors.canvas).catch(() => undefined);
  }, [theme.colors.canvas]);

  useEffect(() => setSystemBarsDark(theme.isDark), [theme.isDark]);
  useIconShortcuts();

  return (
    <>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.colors.canvas },
          animation: theme.reduceMotion ? 'fade' : 'default',
        }}
      />
      <StatusBarScrim />
      <SessionExpiredSheet />
      <RemovalSheet />
      <ServerWakingHost />
      <ToastHost />
      {/* The browser tab's title (web only) */}
      <WebPageTitle />
    </>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
