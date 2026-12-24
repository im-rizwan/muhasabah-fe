import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState, type ComponentType } from 'react';
import { AppRegistry } from 'react-native';

/**
 * An iPhone started by an answer, with nobody looking: iOS allows the app about
 * 30 seconds, and preparing every screen can take most of them on a slow phone.
 * So the answer is sent first. The app follows once that's done, or at once
 * when someone opens it.
 */
export function registerAfter(ready: Promise<void>, loadApp: () => ComponentType): void {
  function AnswerFirst() {
    const [App, setApp] = useState<ComponentType | null>(null);
    useEffect(() => {
      let here = true;
      void ready.then(() => {
        if (!here) return;
        const Loaded = loadApp();
        setApp(() => Loaded);
      });
      return () => {
        here = false;
      };
    }, []);
    return App ? <App /> : null;
  }
  // Nothing drawn yet mustn't count as the app having appeared: the root layout takes the splash away
  SplashScreen.preventAutoHideAsync().catch(() => undefined);
  AppRegistry.registerComponent('main', () => AnswerFirst);
}
