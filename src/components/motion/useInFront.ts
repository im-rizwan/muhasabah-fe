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
