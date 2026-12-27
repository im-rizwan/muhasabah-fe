import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/**
 * Whether the app is on the screen. An animation that never ends has to ask:
 * React Native goes on drawing it with the app in the background, and with the
 * phone's screen off, for as long as Android lets the app live.
 */
export function useInFront(): boolean {
  const [inFront, setInFront] = useState(() => AppState.currentState !== 'background');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => setInFront(state !== 'background'));
    return () => sub.remove();
  }, []);
  return inFront;
}

/**
 * How often the app came back to the screen. As a `key` it makes a small drawing
 * anew: on Android 16, one that was animated just before the app was left can
 * come back in its first state, a switch that is on drawn as off.
 */
export function useReturns(): number {
  const [returns, setReturns] = useState(0);
  useEffect(() => {
    let away = false;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') away = true;
      else if (state === 'active' && away) {
        away = false;
        setReturns((n) => n + 1);
      }
    });
    return () => sub.remove();
  }, []);
  return returns;
}
