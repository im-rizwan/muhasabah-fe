import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { trackingPrayerKeys, trackingPrayersApi, type PrayerStatusName, type PrayerStatusRef } from '@/api/tracking-prayers';
import { createKeyValueStorage, type KeyValueStorage } from '@/services/kv-storage';

/**
 * The four prayer statuses (GET /reference/prayer-statuses: PRAYED_ON_TIME,
 * PRAYED_LATE, QADA, MISSED), shared by Today and Worship › Salah: one query
 * key, one fetch, one set of options. A tap logs with a status id, so the ids
 * are kept on the device too: a prayer can be logged offline, even on a cold
 * start. Ids are cuids from the seed, so the app matches on `name`.
 */

let storage: KeyValueStorage | null = null;
const KEY = 'prayer-statuses';
function store(): KeyValueStorage {
  storage ??= createKeyValueStorage('reference');
  return storage;
}

/** The statuses this device last got ({id, name} only), or undefined. */
export function savedStatuses(): PrayerStatusRef[] | undefined {
  try {
    const raw = store().getString(KEY);
    return raw ? (JSON.parse(raw) as PrayerStatusRef[]) : undefined;
  } catch {
    return undefined;
  }
}

export async function fetchPrayerStatuses(): Promise<PrayerStatusRef[]> {
  const list = await trackingPrayersApi.statuses();
  try {
    store().set(KEY, JSON.stringify(list.map(({ id, name }) => ({ id, name }))));
  } catch {
    // Only a fallback
  }
  return list;
}

export interface PrayerStatuses {
  /** The rows as the server sent them (or as saved on the device). */
  list: PrayerStatusRef[];
  /** PRAYED_ON_TIME → its id, … */
  idOf: Partial<Record<PrayerStatusName, string>>;
  /** An id → its name. */
  nameOf: Record<string, PrayerStatusName>;
  /** False until the ids are known (never fetched on this device and offline). */
  ready: boolean;
}

/** The statuses, from the device copy at once and the server once a day. */
export function usePrayerStatuses(): PrayerStatuses {
  const { data } = useQuery({
    queryKey: trackingPrayerKeys.statuses,
    queryFn: fetchPrayerStatuses,
    initialData: savedStatuses,
    initialDataUpdatedAt: 0,
    staleTime: 24 * 60 * 60_000,
    // Reference data: keep it for the whole session
    gcTime: Infinity,
  });
  return useMemo(() => {
    const idOf: PrayerStatuses['idOf'] = {};
    const nameOf: PrayerStatuses['nameOf'] = {};
    for (const s of data ?? []) {
      idOf[s.name] = s.id;
      nameOf[s.id] = s.name;
    }
    return { list: data ?? [], idOf, nameOf, ready: !!data?.length };
  }, [data]);
}
