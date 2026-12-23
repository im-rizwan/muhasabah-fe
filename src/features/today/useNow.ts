import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/**
 * The device's clock, ticking each minute so open and upcoming prayers turn over by themselves,
 * and read again as the app comes back: opened in the morning after a night in the background,
 * the first tap is for today and not for yesterday.
 */
export function useNow(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), intervalMs);
    const sub = AppState.addEventListener('change', (state) => state === 'active' && setNow(new Date()));
    return () => {
      clearInterval(t);
      sub.remove();
    };
  }, [intervalMs]);
  return now;
}
