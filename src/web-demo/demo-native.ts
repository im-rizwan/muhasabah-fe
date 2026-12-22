import { getLinkingURL } from 'expo-linking';
import { router, type Href } from 'expo-router';
import { Platform, Settings } from 'react-native';
import { applyDemo, stateFrom } from './demo-core';

/**
 * The phone app as a preview build with the fake server in it, for looking at
 * every screen on an emulator or simulator. Set up from the address it is
 * opened with, as the web's test copy is (demo.ts), and never in a real build:
 * scripts/preview-hook.mjs writes the line that calls this.
 *
 *   Android: adb shell am start -a android.intent.action.VIEW -d "muhasabah://demo?go=/worship&data=long"
 *   iOS:     xcrun simctl launch booted com.muhasabah.app -demo "muhasabah://demo?go=/worship&data=long"
 *            (a launch argument, so iOS doesn't ask before opening a link)
 */
export function installNativeDemo(): void {
  const url = Platform.OS === 'ios' ? String(Settings.get('demo') ?? '') : (getLinkingURL() ?? '');
  const query = Object.fromEntries((url.split('?')[1] ?? '').split('&').map((pair) => pair.split('=').map(decodeURIComponent) as [string, string]));
  applyDemo(stateFrom({ get: (name) => query[name] ?? null }));
  const go = query.go;
  // The app opens as it always does, then moves to the screen asked for
  if (go) setTimeout(() => router.navigate(go as Href), 2500);
}
