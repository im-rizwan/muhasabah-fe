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
  type ListItem,
  type QuranLog,
} from '@/api/worship';
import type { Day } from '@/features/shared/dates';
import { deviceCopied } from './deviceCopy';

// Reference data changes only with a release: read once a day, kept for the session and on the device.
const REFERENCE = { staleTime: 24 * 60 * 60_000, gcTime: Infinity } as const;

// ── Salah ─────────────────────────────────────────────────────────────────────

// The five daily prayers are Today's (SalahDay, src/features/today/queries.ts).

export function useOtherPrayers(date: Day) {
  return useQuery({
    queryKey: prayerKeys.other(date),
    queryFn: () => readAll(worshipApi.otherPrayers, { startDate: date, endDate: date }),
  });
}

export function useOtherPrayerTypes() {
  return useQuery({
    queryKey: listKeys.list('other-prayer-types'),
    ...deviceCopied('other-prayer-types', 'account', () => worshipApi.otherPrayerTypes()),
  });
}

// ── Quran ─────────────────────────────────────────────────────────────────────

export function useSurahs() {
  return useQuery({ queryKey: quranKeys.surahs, ...deviceCopied('surahs', 'everyone', worshipApi.surahs), ...REFERENCE });
}

export function useQuranActivityTypes() {
  return useQuery({
    queryKey: quranKeys.activityTypes,
    ...deviceCopied('quran-activity-types', 'everyone', worshipApi.quranActivityTypes),
    ...REFERENCE,
  });
}

export function useQuranRange(startDate: Day, endDate: Day, enabled = true) {
  return useQuery<QuranLog[]>({
    queryKey: quranKeys.range(startDate, endDate),
    queryFn: () => readAll(worshipApi.quranLogs, { startDate, endDate }),
    enabled,
  });
}

/** Where someone stopped in the Quran, what they bookmarked and what they wrote about a verse. */
/** `asked` is false where nobody is signed in: then it stays unknown, and nothing is opened. */
export const useQuranKept = (asked = true) => useQuery({ queryKey: quranKeys.kept, queryFn: worshipApi.quranKept, enabled: asked });

/** How many readings a range holds: the empty state looks back a whole year, not only this month. */
export function useQuranCount(startDate: Day, endDate: Day) {
  return useQuery({
    queryKey: quranKeys.count(startDate, endDate),
    queryFn: async () => (await worshipApi.quranLogs({ startDate, endDate, page: 1, limit: 1 })).total,
  });
}

// ── Dhikr ─────────────────────────────────────────────────────────────────────

export function useDhikrTypes() {
  return useQuery({ queryKey: listKeys.list('dhikr-types'), ...deviceCopied('dhikr-types', 'account', () => worshipApi.dhikrTypes()) });
}

export function useDhikrDay(date: Day) {
  return useQuery({
    queryKey: dhikrKeys.day(date),
    queryFn: () => readAll(worshipApi.dhikrLogs, { startDate: date, endDate: date }),
  });
}

// ── Fasts and giving ─────────────────────────────────────────────────────────

export function useFastingTypes() {
  return useQuery({ queryKey: listKeys.list('fasting-types'), ...deviceCopied('fasting-types', 'account', () => worshipApi.fastingTypes()) });
}

export function useCharityTypes() {
  return useQuery({ queryKey: listKeys.list('charity-types'), ...deviceCopied('charity-types', 'account', () => worshipApi.charityTypes()) });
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

/** The fasts already logged on a day, for the soft same-day notice (FC-Fast-same-day). */
export function useFastingDay(date: Day, enabled: boolean) {
  return useQuery<FastingLog[]>({
    queryKey: fastingKeys.day(date),
    queryFn: () => readAll(worshipApi.fastingLogs, { startDate: date, endDate: date }),
    enabled,
  });
}

/** The person's fasting or charity types, for the section that shows that kind. */
export function useActTypes(kind: 'fasting' | 'charity') {
  const list = kind === 'fasting' ? 'fasting-types' : 'charity-types';
  return useQuery({
    queryKey: listKeys.list(list),
    ...deviceCopied<ListItem[]>(list, 'account', () => (kind === 'fasting' ? worshipApi.fastingTypes() : worshipApi.charityTypes())),
  });
}

/** How many fasts or acts of giving a range holds. */
export function useActCount(kind: 'fasting' | 'charity', startDate: Day, endDate: Day) {
  const keys = kind === 'fasting' ? fastingKeys : charityKeys;
  const read = kind === 'fasting' ? worshipApi.fastingLogs : worshipApi.charityLogs;
  return useQuery({
    queryKey: keys.count(startDate, endDate),
    queryFn: async () => (await read({ startDate, endDate, page: 1, limit: 1 })).total,
  });
}
