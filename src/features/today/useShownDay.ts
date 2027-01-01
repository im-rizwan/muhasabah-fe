import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import type { ZoomLevel } from '@/components/ui/day-zoom';
import type { Day } from '@/features/shared/dates';
import { addDays, longDay } from './date';
import { useLeftFor } from './useLeftFor';

export interface ShownDay {
  /** The day the bar on Today stands on. What is below the bar and follows it reads this, and nothing else. */
  day: Day;
  isToday: boolean;
  /** "Today", "Yesterday" or "Saturday 12 December". */
  name: string;
  /** 0: that day's things. 1 and 2: a finger goes along seven days, or five weeks, and `day` stays until one is opened. */
  level: ZoomLevel;
  /** Goes to another day, or steps back to more of them. */
  lookAt: (to: { day?: Day; level?: ZoomLevel }) => void;
}

export const dayNameOf = (day: Day, today: Day): string => (day === today ? 'Today' : day === addDays(today, -1) ? 'Yesterday' : longDay(day));

/**
 * Which day the bar shows: one place that says it, for the bar and for the page
 * below. It changes once, as a finger lets go at an arrow, or with a tap on an
 * arrow, on "Today" or on a day of the weeks. It never changes while a finger
 * is still down, however far the other day has come in.
 *
 * It is today when the app opens, also after being left for a minute or more,
 * when they come back to this page, and when a new day begins.
 */
export function useShownDay(today: Day): ShownDay {
  const [look, setLook] = useState<{ of: Day; day: Day; level: ZoomLevel }>({ of: today, day: today, level: 0 });
  const back = useCallback(() => setLook({ of: '', day: '', level: 0 }), []);
  useFocusEffect(useCallback(() => back, [back]));
  // Opened again after a while, the app is about today: nobody logs on another day by mistake
  useLeftFor(60_000, back);
  const lookAt = useCallback(
    (to: { day?: Day; level?: ZoomLevel }) => setLook((l) => ({ of: today, day: to.day ?? (l.of === today ? l.day : today), level: to.level ?? (l.of === today ? l.level : 0) })),
    [today]
  );
  const day = look.of === today ? look.day : today;
  return { day, isToday: day === today, name: dayNameOf(day, today), level: look.of === today ? look.level : 0, lookAt };
}
