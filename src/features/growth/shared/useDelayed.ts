// Copied from feat/worship (src/features/worship) so Growth doesn't depend on an unmerged branch; fold the two together once both are in main.
import { useEffect, useState } from 'react';

/** Loading shows only after 400 ms (2-patterns.md), so a quick answer never flashes a skeleton. */
export const LOADING_DELAY_MS = 400;

export function useDelayed(active: boolean, delay = LOADING_DELAY_MS): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!active) {
      setShown(false);
      return undefined;
    }
    const t = setTimeout(() => setShown(true), delay);
    return () => clearTimeout(t);
  }, [active, delay]);
  return active && shown;
}
