import { useQuery, type QueryKey } from '@tanstack/react-query';
import { queryClient } from '@/api/query-client';
import { routineApi, routineKeys, type Goal } from '@/api/routine';
import { deviceCopied } from '@/features/worship/deviceCopy';
import { outbox } from '@/sync';

/**
 * The list as the server last gave it, kept on the device, with what this
 * device has changed and not sent yet laid over it: a thing added offline is
 * still there after the app is closed and opened again offline.
 */
function copied<T>(name: string, queryKey: QueryKey, read: () => Promise<T>) {
  const options = deviceCopied(name, 'account', read);
  return {
    ...options,
    initialData: () => {
      const saved = options.initialData();
      return saved === undefined ? undefined : outbox.pendingOver(queryKey, saved);
    },
  };
}

/** The whole routine, the things taken out included, so Today opens with it offline. */
export function useRoutine() {
  return useQuery({ queryKey: routineKeys.items, ...copied('routine-items', routineKeys.items, routineApi.items) });
}

/** Every goal, newest first, with how far each has come. */
export function useGoals() {
  return useQuery({ queryKey: routineKeys.goals, ...copied('routine-goals', routineKeys.goals, routineApi.goals) });
}

/** The versions of the routine, when each is on, and the excused days. */
export function useCalendar() {
  return useQuery({ queryKey: routineKeys.calendar, ...copied('routine-calendar', routineKeys.calendar, routineApi.calendar) });
}

// A goal moves when the thing itself is logged (a prayer, pages, a fast), not only when it is
// ticked: once such logs are sent, the goals on screen are read again.
let logged = false;
outbox.subscribe((e) => {
  if (e.type === 'sent' && e.entry.path.startsWith('/tracking/')) logged = true;
  else if (e.type === 'reset') logged = false;
  else if (e.type === 'drained' && logged) {
    logged = false;
    if (queryClient.getQueryData<Goal[]>(routineKeys.goals)?.length) void queryClient.invalidateQueries({ queryKey: routineKeys.goals });
  }
});
