import { useQuery } from '@tanstack/react-query';
import { readAll } from '@/api/growth';
import { holdKeys, intentionKeys, intentionsApi, taskKeys } from '@/api/intentions';
import { deviceCopied } from '@/features/worship/deviceCopy';
import { shiftDay, today, type Day } from '@/features/shared/dates';
import { CARRY_DAYS, newestTaskDay, oldestTaskDay } from './logic';

// Reference data changes only with a release: read once a day, kept for the session and on the device,
// so a task made offline on a cold start still gets its status and importance.
const REFERENCE = { staleTime: 24 * 60 * 60_000, gcTime: Infinity } as const;

/** Every intention, archived ones included: the screens show the others, the add sheet checks names against all. */
export function useIntentions() {
  return useQuery({ queryKey: intentionKeys.list, ...deviceCopied('intentions', 'account', () => intentionsApi.intentions(true)) });
}

/** Holds whose range includes the day ("Holding now" for today). */
export function useHoldsOn(day: Day) {
  return useQuery({ queryKey: holdKeys.day(day), queryFn: () => readAll(intentionsApi.holds, { startDate: day, endDate: day }) });
}

/** Every hold, newest first: how often each intention was held. A hold is made now and then, so a short list. */
export function useEveryHold() {
  return useQuery({ queryKey: holdKeys.every, queryFn: () => readAll(intentionsApi.holds) });
}

/** One day's tasks, as the API sends them (newest first). */
export function useTasksOn(day: Day, enabled = true) {
  return useQuery({ queryKey: taskKeys.day(day), queryFn: () => readAll(intentionsApi.tasks, { startDate: day, endDate: day }), enabled });
}

/** Tomorrow to a year ahead (Coming up). */
export function useTasksAhead(enabled = true) {
  return useQuery({
    queryKey: taskKeys.ahead,
    queryFn: () => readAll(intentionsApi.tasks, { startDate: shiftDay(today(), 1), endDate: newestTaskDay() }),
    enabled,
  });
}

/** The last few days before today: what was left undone in them shows on Today. */
export function useTasksRecent(enabled = true) {
  return useQuery({
    queryKey: taskKeys.recent,
    queryFn: () => readAll(intentionsApi.tasks, { startDate: shiftDay(today(), -CARRY_DAYS), endDate: shiftDay(today(), -1) }),
    enabled,
  });
}

/** A year back to yesterday (Earlier). */
export function useTasksEarlier(enabled = true) {
  return useQuery({
    queryKey: taskKeys.earlier,
    queryFn: () => readAll(intentionsApi.tasks, { startDate: oldestTaskDay(), endDate: shiftDay(today(), -1) }),
    enabled,
  });
}

export function useTaskStatuses() {
  return useQuery({ queryKey: taskKeys.statuses, ...deviceCopied('task-statuses', 'everyone', intentionsApi.taskStatuses), ...REFERENCE });
}

export function useTaskPriorities() {
  return useQuery({ queryKey: taskKeys.priorities, ...deviceCopied('task-priorities', 'everyone', intentionsApi.taskPriorities), ...REFERENCE });
}
