import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBarScrim } from '@/components/layout/StatusBarScrim';
import { usePauseSettings } from '@/features/pause/settings';
import { NOTHING_KNOWN } from '@/features/pause/plan';
import { Tell } from '@/features/pause/Tell';
import { useNow } from '@/features/today/useNow';
import { localDay } from '@/features/today/date';
import { fontAssets, ThemeProvider, useTheme } from '@/theme';
import { setSystemBarsDark } from '@/utils/system-bars';
import { knownFrom, usePlace } from '@/trial-app/place';

SplashScreen.preventAutoHideAsync().catch(() => undefined);
usePauseSettings.getState().load('trial');

export default function TrialLayout() {
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const ready = fontsLoaded || !!fontError;
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);
  if (!ready) return null;
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <KeyboardProvider>
          <ThemeProvider>
            <Themed />
          </ThemeProvider>
        </KeyboardProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function Themed() {
  const theme = useTheme();
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(theme.colors.canvas).catch(() => undefined);
  }, [theme.colors.canvas]);
  useEffect(() => setSystemBarsDark(theme.isDark), [theme.isDark]);
  const place = usePlace((s) => s.place);
  const day = localDay(useNow());
  const known = useMemo(() => (place ? knownFrom(place, day) : NOTHING_KNOWN), [place, day]);
  return (
    <>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <Tell known={known} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.canvas }, animation: theme.reduceMotion ? 'fade' : 'default' }} />
      <StatusBarScrim />
    </>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
