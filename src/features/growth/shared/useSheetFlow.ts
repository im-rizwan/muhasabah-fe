// Copied from feat/worship (src/features/worship) so Growth doesn't depend on an unmerged branch; fold the two together once both are in main.
import { useCallback, useRef, useState } from 'react';

/**
 * Sheets are platform modals and one can't open over another, so a sheet that
 * leads to another (Add a type, Which day, Juz) closes first and the next one
 * opens once it has gone. Give every sheet `visible={flow.is(name)}` and
 * `onClosed={flow.onClosed}`.
 */
export function useSheetFlow<K extends string>() {
  const [open, setOpen] = useState<K | null>(null);
  const next = useRef<K | null>(null);

  /** Opens a sheet straight away (nothing else is open). */
  const show = useCallback((k: K) => {
    next.current = null;
    setOpen(k);
  }, []);

  /** Closes the open sheet, then opens `k` once it has gone. */
  const swap = useCallback(
    (k: K) => {
      if (open === null) {
        setOpen(k);
        return;
      }
      next.current = k;
      setOpen(null);
    },
    [open]
  );

  const close = useCallback(() => {
    next.current = null;
    setOpen(null);
  }, []);

  const onClosed = useCallback(() => {
    const k = next.current;
    next.current = null;
    if (k) setOpen(k);
  }, []);

  const is = useCallback((k: K) => open === k, [open]);

  return { open, show, swap, close, onClosed, is };
}
