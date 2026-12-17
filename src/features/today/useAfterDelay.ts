import { useEffect, useState } from 'react';

/** 2-patterns.md: show a Loader or Skeleton only after 400 ms, so quick loads never flash. */
export const LOADING_DELAY_MS = 400;

/** True once `active` has stayed true for `ms`. */
export function useAfterDelay(active: boolean, ms = LOADING_DELAY_MS): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!active) {
      setShown(false);
      return;
    }
    const t = setTimeout(() => setShown(true), ms);
    return () => clearTimeout(t);
  }, [active, ms]);
  return active && shown;
}
