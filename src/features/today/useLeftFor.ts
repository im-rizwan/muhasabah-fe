import { useEffect } from 'react';
import { AppState } from 'react-native';

/** Calls back when the app is opened again after it was left for at least `ms`. A glance at a message doesn't count. */
export function useLeftFor(ms: number, onBack: () => void): void {
  useEffect(() => {
    let left: number | null = null;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') left = Date.now();
      else if (state === 'active' && left !== null) {
        const away = Date.now() - left;
        left = null;
        if (away >= ms) onBack();
      }
    });
    return () => sub.remove();
  }, [ms, onBack]);
}
