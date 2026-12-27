import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

/**
 * What stands above the prayers, decided when Today comes into view and kept
 * until they leave it or the day ends. A log can change what belongs there (a
 * welcome that has done its work, a card that waited for it), and the circles
 * would move under the finger that is about to press the next one.
 *
 * Follows `value` until `ready`.
 */
export function useSteady<T>(value: T, ready: boolean, day: string): T {
  const [held, setHeld] = useState<{ day: string; value: T } | null>(null);
  useFocusEffect(useCallback(() => () => setHeld(null), []));
  const keeps = held?.day === day;
  if (ready && !keeps) setHeld({ day, value });
  return keeps ? held.value : value;
}
