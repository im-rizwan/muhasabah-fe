import { useCallback, useRef, useState } from 'react';

/**
 * Controlled-or-uncontrolled state, as in the web reference: when `value` is
 * given the parent owns the state; otherwise it starts at `defaultValue` and
 * the component keeps it. `onChange` is called either way.
 */
export function useControllable<T>(
  value: T | undefined,
  defaultValue: T,
  onChange?: (next: T) => void
): [T, (next: T) => void] {
  const [own, setOwn] = useState<T>(defaultValue);
  const controlled = value !== undefined;
  const current = controlled ? value : own;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const set = useCallback(
    (next: T) => {
      if (!controlled) setOwn(next);
      onChangeRef.current?.(next);
    },
    [controlled]
  );
  return [current, set];
}
