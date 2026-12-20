import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { rhythmApi, rhythmKeys, type RangeInsights } from '@/api/rhythm';
import { trackingPrayerKeys, type PrayerStatusRef } from '@/api/tracking-prayers';
import { savedStatuses } from '@/features/shared/prayer-statuses';
import { createKeyValueStorage, type KeyValueStorage } from '@/services/kv-storage';
import { useAuthStore } from '@/store/auth';
import { outbox } from '@/sync';
import type { QueuedMutation } from '@/sync/types';
import { localDay } from '@/features/today/date';
import type { Day } from './dates';

// ── Today and the account's first day ──────────────────────────────────────

/**
 * Today on the phone's own calendar, as every log is dated (Today, Salah and
 * Worship date logs with localDay; api note 114: the phone's local date
 * decides the day). Not the profile's time zone, which follows the prayer
 * location and can be another city's. Kept current: checked every minute and
 * whenever the app comes back to the foreground, so a screen left open
 * overnight moves on to the new day.
 */
export function useRhythmToday(): Day {
  const [day, setDay] = useState(() => localDay());
  useEffect(() => {
    const check = () => setDay(localDay());
    check();
    const timer = setInterval(check, 60_000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
  return day;
}

/** The day the account began, on the phone's calendar like today (api note 116): days before it are "before you joined". */
export function useJoinDay(): Day | null {
  const createdAt = useAuthStore((s) => s.user?.createdAt ?? null);
  return createdAt ? localDay(new Date(createdAt)) : null;
}

// ── The device's copy ──────────────────────────────────────────────────────

/** How many ranges the device keeps; the oldest read goes first. */
const KEEP = 24;
const INDEX = 'index';

let storage: KeyValueStorage | null = null;
function store(): KeyValueStorage {
  storage ??= createKeyValueStorage('rhythm-insights');
  return storage;
}

interface Saved {
  owner: string;
  data: RangeInsights;
}

const keyOf = (start: Day, end: Day) => `${start}_${end}`;

/**
 * The last answer this device read for the range, for the signed-in account
 * only (on a shared phone the next person never sees it), so Rhythm opens
 * offline on what this device last saw (RH-Offline).
 */
export function savedInsights(start: Day, end: Day): RangeInsights | undefined {
  const owner = useAuthStore.getState().user?.id;
  if (!owner) return undefined;
  try {
    const raw = store().getString(keyOf(start, end));
    if (!raw) return undefined;
    const saved = JSON.parse(raw) as Saved;
    return saved.owner === owner ? saved.data : undefined;
  } catch {
    return undefined;
  }
}

function keep(start: Day, end: Day, owner: string, data: RangeInsights): void {
  try {
    const key = keyOf(start, end);
    const index = (JSON.parse(store().getString(INDEX) ?? '[]') as string[]).filter((k) => k !== key);
    index.push(key);
    while (index.length > KEEP) store().remove(index.shift()!);
    store().set(key, JSON.stringify({ owner, data } satisfies Saved));
    store().set(INDEX, JSON.stringify(index));
  } catch {
    // Only a fallback
  }
}

/** Reads the range and keeps the answer, unless the account changed while it was on its way (a cold start can take a minute). */
async function readAndKeep(start: Day, end: Day): Promise<RangeInsights> {
  const askedBy = useAuthStore.getState().user?.id ?? null;
  const data = await rhythmApi.insights(start, end);
  if (askedBy && useAuthStore.getState().user?.id === askedBy) keep(start, end, askedBy, data);
  return data;
}

/** Tests only: start from an empty device. */
export function __resetRhythmCopiesForTests(): void {
  storage = null;
}

// ── Reading ────────────────────────────────────────────────────────────────

/**
 * One range's calendars and totals, in one call. Starts from the device's
 * copy (shown at once, refreshed straight away), and is shared by the Rhythm
 * screen and the reports, so opening a report for the same range is instant.
 */
export function useRangeInsights(start: Day, end: Day) {
  return useQuery({
    queryKey: rhythmKeys.range(start, end),
    queryFn: () => readAndKeep(start, end),
    initialData: () => savedInsights(start, end),
    initialDataUpdatedAt: 0,
  });
}

/**
 * Keeps what Rhythm shows in step with what was logged elsewhere: once this
 * device's writes reach the server, every range is marked stale (nothing is
 * sent then), and the one on screen is read again when it comes into view, or
 * at once if it is in view. So logging on Today costs no Rhythm request until
 * Rhythm is looked at.
 */
export function useRhythmFreshness(start: Day, end: Day): void {
  const queryClient = useQueryClient();
  const [focused, setFocused] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      const state = queryClient.getQueryState(rhythmKeys.range(start, end));
      const synced = outbox.lastSyncedAt ?? 0;
      if (state?.data && state.dataUpdatedAt > 0 && synced > state.dataUpdatedAt) {
        void queryClient.invalidateQueries({ queryKey: rhythmKeys.range(start, end), refetchType: 'active' });
      }
      return () => setFocused(false);
    }, [queryClient, start, end])
  );

  const seen = useRef(outbox.lastSyncedAt);
  useEffect(
    () =>
      outbox.subscribe((e) => {
        // Only when something was sent since the last time
        if (e.type !== 'drained' || outbox.lastSyncedAt === seen.current) return;
        seen.current = outbox.lastSyncedAt;
        void queryClient.invalidateQueries({ queryKey: rhythmKeys.all, refetchType: 'none' });
        if (focused) void queryClient.invalidateQueries({ queryKey: rhythmKeys.range(start, end), refetchType: 'active' });
      }),
    [queryClient, focused, start, end]
  );
}

/** A "not prayed" status id, from the statuses already on the device (no request of its own). */
export function useIsMissed(): (statusId: string) => boolean {
  const queryClient = useQueryClient();
  return useCallback(
    (statusId: string) => {
      const list = queryClient.getQueryData<PrayerStatusRef[]>(trackingPrayerKeys.statuses) ?? savedStatuses() ?? [];
      return list.find((s) => s.id === statusId)?.name === 'MISSED';
    },
    [queryClient]
  );
}

/** The writes queued on this device, kept current as they are queued, sent or cleared. */
export function useQueuedWrites(): readonly QueuedMutation[] {
  const [entries, setEntries] = useState(() => outbox.entries);
  useEffect(() => {
    setEntries(outbox.entries);
    return outbox.subscribe((e) => {
      if (e.type === 'changed' || e.type === 'sent' || e.type === 'reset' || e.type === 'rejected') setEntries(outbox.entries);
    });
  }, []);
  return entries;
}
