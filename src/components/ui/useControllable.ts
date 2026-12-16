import { useCallback, useRef, useState } from 'react';

/**
 * Controlled-or-uncontrolled state, as in the web reference: when the parent
 * controls the value it owns the state; otherwise it starts at `defaultValue`
 * and the component keeps it. `onChange` is called either way.
 *
 * By default a value of `undefined` means "uncontrolled". Where `undefined` is
 * itself a value the parent may set ("nothing chosen" in Rating, DayStrip and
 * MemberSwitcher), pass `controlled` explicitly, usually `'value' in props`,
 * so that a parent resetting to `undefined` shows nothing chosen instead of
 * falling back to the last value the component kept.
 */
export function useControllable<T>(
  value: T | undefined,
  defaultValue: T,
  onChange?: (next: T) => void,
  controlled: boolean = value !== undefined
): [T, (next: T) => void] {
  const [own, setOwn] = useState<T>(defaultValue);
  const current = controlled ? (value as T) : own;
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
