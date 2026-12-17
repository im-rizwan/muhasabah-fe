import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import {
  trackingPrayerKeys,
  trackingPrayersApi,
  type DailyPrayerLog,
  type PrayerStatusName,
  type PrayerStatusRef,
} from '@/api/tracking-prayers';
import { trackingSummaryApi, trackingSummaryKeys } from '@/api/tracking-summary';
import { createKeyValueStorage, type KeyValueStorage } from '@/services/kv-storage';
import { addDays } from './date';

// ── Prayer statuses ─────────────────────────────────────────────────────────
// A tap logs with a status id, so the four ids are kept on the device: a
// prayer can be logged offline, even on a cold start.

let storage: KeyValueStorage | null = null;
const STATUSES_KEY = 'prayer-statuses';
function store(): KeyValueStorage {
  storage ??= createKeyValueStorage('today');
  return storage;
}

export function savedStatuses(): PrayerStatusRef[] | undefined {
  try {
    const raw = store().getString(STATUSES_KEY);
    return raw ? (JSON.parse(raw) as PrayerStatusRef[]) : undefined;
  } catch {
    return undefined;
  }
}

async function fetchStatuses(): Promise<PrayerStatusRef[]> {
  const list = await trackingPrayersApi.statuses();
  try {
    store().set(STATUSES_KEY, JSON.stringify(list.map(({ id, name }) => ({ id, name }))));
  } catch {
    // Only a fallback
  }
  return list;
}

export interface StatusIds {
  idOf: Partial<Record<PrayerStatusName, string>>;
  nameOf: Record<string, PrayerStatusName>;
}

export function usePrayerStatuses(): StatusIds & { ready: boolean } {
  const { data } = useQuery({
    queryKey: trackingPrayerKeys.statuses,
    queryFn: fetchStatuses,
    initialData: savedStatuses,
    initialDataUpdatedAt: 0,
    staleTime: 24 * 60 * 60_000,
  });
  return useMemo(() => {
    const idOf: StatusIds['idOf'] = {};
    const nameOf: StatusIds['nameOf'] = {};
    for (const s of data ?? []) {
      idOf[s.name] = s.id;
      nameOf[s.id] = s.name;
    }
    return { idOf, nameOf, ready: !!data?.length };
  }, [data]);
}

// ── Days ────────────────────────────────────────────────────────────────────

/** Today: every tracker for the day in one call. */
export function useDaySummary(day: string) {
  return useQuery({ queryKey: trackingSummaryKeys.day(day), queryFn: () => trackingSummaryApi.day(day) });
}

/** A past day's five prayers (Worship › Salah): the list call with startDate = endDate. */
export function useDailyPrayers(day: string) {
  return useQuery({
    queryKey: trackingPrayerKeys.daily(day),
    queryFn: () => trackingPrayersApi.daily(day),
    select: (page): DailyPrayerLog[] => page.items,
  });
}

export function usePrayerLocations() {
  return useQuery({ queryKey: trackingPrayerKeys.locations, queryFn: () => trackingPrayersApi.locations(), staleTime: 10 * 60_000 });
}

/**
 * Back after 2+ quiet days (TD-Return): nothing logged yesterday or the day
 * before, on an account older than that. No count of days away is kept.
 */
export function useQuietDays(today: string, accountStart: string | null) {
  const from = addDays(today, -2);
  const to = addDays(today, -1);
  const eligible = !!accountStart && accountStart <= from;
  const { data } = useQuery({
    queryKey: trackingSummaryKeys.days(from, to),
    queryFn: () => trackingSummaryApi.days(from, to),
    enabled: eligible,
  });
  return eligible && !!data && data.days.every((d) => d.total === 0);
}
