import { useQuery } from '@tanstack/react-query';
import { growthApi, healthKeys, readAll } from '@/api/growth';
import { oldestLogDay, today } from '@/features/shared/dates';

const pastYear = () => ({ startDate: oldestLogDay(), endDate: today() });

/** The past year of each health log, newest first (a log can't be older than that). */
export function useSleepLogs() {
  return useQuery({ queryKey: healthKeys.sleep, queryFn: () => readAll(growthApi.sleepLogs, pastYear()) });
}

export function useFitnessLogs() {
  return useQuery({ queryKey: healthKeys.fitness, queryFn: () => readAll(growthApi.fitnessLogs, pastYear()) });
}

export function useNutritionLogs() {
  return useQuery({ queryKey: healthKeys.nutrition, queryFn: () => readAll(growthApi.nutritionLogs, pastYear()) });
}

export function useFitrahLogs() {
  return useQuery({ queryKey: healthKeys.fitrah, queryFn: () => readAll(growthApi.fitrahLogs, pastYear()) });
}

/** Every night ever logged: the list's total, read with a page of one. */
export function useNightsLogged() {
  return useQuery({ queryKey: healthKeys.nights, queryFn: async () => (await growthApi.sleepLogs({ page: 1, limit: 1 })).total });
}

/** LOW, MEDIUM, HIGH: fixed, so read once. */
export function useIntensities() {
  return useQuery({ queryKey: healthKeys.intensities, queryFn: growthApi.fitnessIntensities, staleTime: Infinity });
}
