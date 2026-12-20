import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { today, type Day } from '@/features/shared/dates';

/**
 * Today's date, kept current: it moves on just after midnight, and is checked
 * again whenever the app comes back to the foreground (a timer doesn't run
 * while the app is in the background). So a screen left open overnight shows
 * the new day, not yesterday as "today".
 */
export function useToday(): Day {
  const [day, setDay] = useState(today);
  useEffect(() => {
    const check = () => setDay(today());
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
    const timer = setTimeout(check, next.getTime() - now.getTime());
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [day]);
  return day;
}
