import { format } from 'date-fns';
import { fromDay, shiftDay, type Day } from '@/features/shared/dates';

/** "today", "yesterday", "12 December", or "12 December 2025" in another year. */
export function shortDay(day: Day, today: Day): string {
  if (day === today) return 'today';
  if (day === shiftDay(today, -1)) return 'yesterday';
  return format(fromDay(day), day.slice(0, 4) === today.slice(0, 4) ? 'd MMMM' : 'd MMMM yyyy');
}
