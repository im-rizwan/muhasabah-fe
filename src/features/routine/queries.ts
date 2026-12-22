import { useQuery } from '@tanstack/react-query';
import { routineApi, routineKeys } from '@/api/routine';
import { deviceCopied } from '@/features/worship/deviceCopy';

/** The whole routine, the things taken out included. Kept on the device, so Today opens with it offline. */
export function useRoutine() {
  return useQuery({ queryKey: routineKeys.items, ...deviceCopied('routine-items', 'account', routineApi.items) });
}

/** Every goal, newest first, with how far each has come. */
export function useGoals() {
  return useQuery({ queryKey: routineKeys.goals, ...deviceCopied('routine-goals', 'account', routineApi.goals) });
}
