import { useQuery } from '@tanstack/react-query';
import {
  charityKeys,
  fastingKeys,
  dhikrKeys,
  listKeys,
  prayerKeys,
  quranKeys,
  readAll,
  worshipApi,
  type CharityLog,
  type FastingLog,
  type QuranLog,
} from '@/api/worship';
import type { Day } from './dates';

// Reference data changes only with a release.
const REFERENCE = { staleTime: Infinity, gcTime: Infinity } as const;

// ── Salah ─────────────────────────────────────────────────────────────────────

export function useDailyPrayers(date: Day) {
  return useQuery({ queryKey: prayerKeys.daily(date), queryFn: () => worshipApi.dailyPrayers(date) });
}

export function usePrayerStatuses() {
  return useQuery({ queryKey: prayerKeys.statuses, queryFn: worshipApi.prayerStatuses, ...REFERENCE });
}

export function usePrayerTimesToday() {
  return useQuery({ queryKey: prayerKeys.timesToday, queryFn: worshipApi.prayerTimesToday, staleTime: 5 * 60_000 });
}

export function useOtherPrayers(date: Day) {
  return useQuery({
    queryKey: prayerKeys.other(date),
    queryFn: () => readAll(worshipApi.otherPrayers, { startDate: date, endDate: date }),
  });
}

export function useOtherPrayerTypes() {
  return useQuery({ queryKey: listKeys.list('other-prayer-types'), queryFn: () => worshipApi.otherPrayerTypes() });
}

// ── Quran ─────────────────────────────────────────────────────────────────────

export function useSurahs() {
  return useQuery({ queryKey: quranKeys.surahs, queryFn: worshipApi.surahs, ...REFERENCE });
}

export function useQuranActivityTypes() {
  return useQuery({ queryKey: quranKeys.activityTypes, queryFn: worshipApi.quranActivityTypes, ...REFERENCE });
}

export function useQuranRange(startDate: Day, endDate: Day, enabled = true) {
  return useQuery<QuranLog[]>({
    queryKey: quranKeys.range(startDate, endDate),
    queryFn: () => readAll(worshipApi.quranLogs, { startDate, endDate }),
    enabled,
  });
}

// ── Dhikr ─────────────────────────────────────────────────────────────────────

export function useDhikrTypes() {
  return useQuery({ queryKey: listKeys.list('dhikr-types'), queryFn: () => worshipApi.dhikrTypes() });
}

export function useDhikrDay(date: Day) {
  return useQuery({
    queryKey: dhikrKeys.day(date),
    queryFn: () => readAll(worshipApi.dhikrLogs, { startDate: date, endDate: date }),
  });
}

// ── Fasts and giving ─────────────────────────────────────────────────────────

export function useFastingTypes() {
  return useQuery({ queryKey: listKeys.list('fasting-types'), queryFn: () => worshipApi.fastingTypes() });
}

export function useCharityTypes() {
  return useQuery({ queryKey: listKeys.list('charity-types'), queryFn: () => worshipApi.charityTypes() });
}

export function useFastingRange(startDate: Day, endDate: Day, enabled = true) {
  return useQuery<FastingLog[]>({
    queryKey: fastingKeys.range(startDate, endDate),
    queryFn: () => readAll(worshipApi.fastingLogs, { startDate, endDate }),
    enabled,
  });
}

export function useCharityRange(startDate: Day, endDate: Day, enabled = true) {
  return useQuery<CharityLog[]>({
    queryKey: charityKeys.range(startDate, endDate),
    queryFn: () => readAll(worshipApi.charityLogs, { startDate, endDate }),
    enabled,
  });
}

/** How many logs a range holds: one tiny page and its total. */
export function useFastingCount(startDate: Day, endDate: Day) {
  return useQuery({
    queryKey: fastingKeys.count(startDate, endDate),
    queryFn: async () => (await worshipApi.fastingLogs({ startDate, endDate, page: 1, limit: 1 })).total,
  });
}

export function useCharityCount(startDate: Day, endDate: Day) {
  return useQuery({
    queryKey: charityKeys.count(startDate, endDate),
    queryFn: async () => (await worshipApi.charityLogs({ startDate, endDate, page: 1, limit: 1 })).total,
  });
}

/** The fasts already logged on a day, for the soft same-day notice (FC-Fast-same-day). */
export function useFastingDay(date: Day, enabled: boolean) {
  return useQuery<FastingLog[]>({
    queryKey: fastingKeys.day(date),
    queryFn: () => readAll(worshipApi.fastingLogs, { startDate: date, endDate: date }),
    enabled,
  });
}
