import { getLinkingURL } from 'expo-linking';
import { router, type Href } from 'expo-router';
import { store } from 'expo-router/build/global-state/router-store';
import { Platform, Settings } from 'react-native';
import { applyDemo, stateFrom } from './demo-core';

/**
 * The phone app as a preview build with the fake server in it, for looking at
 * every screen on an emulator or simulator. Set up from the address it is
 * opened with, as the web's test copy is (demo.ts), and never in a real build:
 * scripts/preview-hook.mjs writes the line that calls this.
 *
 *   Android: adb shell am start -a android.intent.action.VIEW -d "muhasabah:///?go=/worship&data=long"
 *   iOS:     xcrun simctl launch booted com.muhasabah.app -demo "muhasabah://demo?go=/worship&data=long"
 *            (a launch argument, so iOS doesn't ask before opening a link)
 */
export function installNativeDemo(): void {
  const url = Platform.OS === 'ios' ? String(Settings.get('demo') ?? '') : (getLinkingURL() ?? '');
  const query = Object.fromEntries((url.split('?')[1] ?? '').split('&').map((pair) => pair.split('=').map(decodeURIComponent) as [string, string]));
  applyDemo(stateFrom({ get: (name) => query[name] ?? null }));
  const go = query.go;
  if (go) setTimeout(() => goTo(go), 2000);
}

/**
 * The app opens as it always does, then moves to the screen asked for. A slow
 * emulator may still be starting, or finish its own first redirect afterwards,
 * so this asks again until the app has stayed there for a second.
 */
function goTo(go: string, seen = 0, tries = 0): void {
  if (seen > 1 || tries > 15) return;
  let there = false;
  try {
    there = store.getRouteInfo().pathname === go.split('?')[0];
    if (!there) router.navigate(go as Href);
  } catch {
    // The router isn't up yet
  }
  setTimeout(() => goTo(go, there ? seen + 1 : 0, tries + 1), 700);
}
