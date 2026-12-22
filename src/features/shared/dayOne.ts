import { queryClient } from '@/api/query-client';
import { rhythmKeys } from '@/api/rhythm';
import { useAuthStore } from '@/store/auth';
import { newestLogDay, oldestLogDay, today, type Day } from './dates';

/**
 * Day one: the day the account was made, by the clock of the person's device,
 * or the first entry of an account that has earlier ones. Muhasabah looks at
 * what is done from then on, so nothing before it is shown, counted or asked
 * for. A new phone or a reinstall changes nothing.
 */
export function dayOneOf(createdAt: string | null | undefined, firstLogged: Day | null | undefined): Day | null {
  const joined = createdAt ? today(new Date(createdAt)) : null;
  if (!joined || !firstLogged) return joined ?? firstLogged ?? null;
  return joined < firstLogged ? joined : firstLogged;
}

/** The account's first entry as this device knows it now: undefined until it has been read once. */
const firstLogged = () => queryClient.getQueryData<{ date: Day | null }>(rhythmKeys.firstDay)?.date;

/** The oldest day something can be logged for: day one, and never more than the API's year back. */
export function firstLogDay(now: Date = new Date()): Day {
  const [oldest, one] = [oldestLogDay(now), dayOneOf(useAuthStore.getState().user?.createdAt, firstLogged())];
  // (a device whose clock is behind the day the account was made still logs today)
  return one && one > oldest ? (one < today(now) ? one : today(now)) : oldest;
}

/** Whether a day takes a log. Before it's known whether there are entries older than the account, an older day isn't turned away. */
export function canLogOn(day: Day, now: Date = new Date()): boolean {
  return day >= (firstLogged() === undefined ? oldestLogDay(now) : firstLogDay(now)) && day <= newestLogDay(now);
}
