import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { rhythmApi, rhythmKeys, type RangeInsights } from '@/api/rhythm';
import { trackingPrayerKeys, type PrayerStatusRef } from '@/api/tracking-prayers';
import { savedStatuses } from '@/features/shared/prayer-statuses';
import type { KeyValueStorage } from '@/services/kv-storage';
import { personalStorage, stillHere } from '@/services/personal';
import { useAuthStore } from '@/store/auth';
import { deviceCopied } from '@/features/worship/deviceCopy';
import { outbox } from '@/sync';
import type { QueuedMutation } from '@/sync/types';
import { dayOneOf, firstLogDay } from '@/features/shared/dayOne';
import { localDay } from '@/features/today/date';
import { addDays, type Day } from './dates';
import { ROUTINE_DAY } from './pending';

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

/**
 * The first day there is to look back on (shared/dayOne.ts): the day the
 * account began, or an earlier entry. Rhythm begins there: days before it
 * aren't drawn or counted, and Earlier stops.
 */
export function useFirstDay(): Day | null {
  return useFirstDayRead().firstDay;
}

/** The same, and whether it is certain: until the server (or this device's copy) has said so, there may be entries older than the account. */
export function useFirstDayRead(): { firstDay: Day | null; known: boolean } {
  const createdAt = useAuthStore((s) => s.user?.createdAt ?? null);
  const { data } = useQuery({ queryKey: rhythmKeys.firstDay, ...deviceCopied('rhythm-first-day', 'account', rhythmApi.firstDay) });
  return { firstDay: dayOneOf(createdAt, data?.date), known: data !== undefined };
}

/** The oldest day a log can have (shared/dayOne.ts), kept current while a screen is open. */
export function useFirstLogDay(): Day {
  useFirstDay();
  return firstLogDay();
}

/** A log can be dated at most this long ago, so an account older than it keeps its first day. */
const BACK_DAYS = 366;

// ── The device's copy ──────────────────────────────────────────────────────

/** How many ranges the device keeps; the oldest read goes first. */
const KEEP = 40;
const INDEX = 'index';

let storage: KeyValueStorage | null = null;
function store(): KeyValueStorage {
  storage ??= personalStorage('rhythm-insights');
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

/** When the answer now held for each range was asked for (ms), so a write sent before then is in it. */
const askedAtOf = new Map<string, number>();

/** When the range's last good answer was asked for; 0 when none has come in this run (only the device's copy). */
export function answerAskedAt(start: Day, end: Day): number {
  return askedAtOf.get(keyOf(start, end)) ?? 0;
}

/** Reads the range and keeps the answer, unless the person signed out, or erased what they had, while it was counted. */
export async function readAndKeep(start: Day, end: Day): Promise<RangeInsights> {
  const askedBy = useAuthStore.getState().user?.id ?? null;
  const askedAt = Date.now();
  const same = stillHere();
  const data = await rhythmApi.insights(start, end, localDay());
  askedAtOf.set(keyOf(start, end), Math.max(askedAt, askedAtOf.get(keyOf(start, end)) ?? 0));
  if (askedBy && same() && useAuthStore.getState().user?.id === askedBy) keep(start, end, askedBy, data);
  return data;
}

/** Tests only: start from an empty device. */
export function __resetRhythmCopiesForTests(): void {
  storage = null;
  askedAtOf.clear();
  sent = [];
}

// ── Reading ────────────────────────────────────────────────────────────────

/**
 * One range's calendars and totals, in one call. Starts from the device's
 * copy (shown at once, refreshed straight away), and is shared by the Rhythm
 * screen and the reports, so opening a report for the same range is instant.
 */
export function useRangeInsights(start: Day, end: Day, enabled = true) {
  return useQuery({
    enabled,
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
export function useRhythmFreshness(start: Day, end: Day, firstDay?: Day | null): void {
  const queryClient = useQueryClient();
  // Someone new can log a day before their first: then it is their first, and the page begins there
  const firstCanMove = firstDay === null || (firstDay !== undefined && firstDay > addDays(localDay(), -BACK_DAYS));
  const [focused, setFocused] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      const state = queryClient.getQueryState(rhythmKeys.range(start, end));
      const synced = outbox.lastSyncedAt ?? 0;
      // Set beside when the answer was asked for: a log that landed while it was on its way isn't in it
      if (state?.data && state.dataUpdatedAt > 0 && synced > (answerAskedAt(start, end) || state.dataUpdatedAt)) {
        void queryClient.invalidateQueries({ queryKey: rhythmKeys.range(start, end), refetchType: 'active' });
        if (firstCanMove) void queryClient.invalidateQueries({ queryKey: rhythmKeys.firstDay, refetchType: 'active' });
      }
      return () => setFocused(false);
    }, [queryClient, start, end, firstCanMove])
  );

  const seen = useRef(outbox.lastSyncedAt);
  useEffect(
    () =>
      outbox.subscribe((e) => {
        // Only when something was sent since the last time
        if (e.type !== 'drained' || outbox.lastSyncedAt === seen.current) return;
        seen.current = outbox.lastSyncedAt;
        void queryClient.invalidateQueries({ queryKey: rhythmKeys.all, refetchType: 'none' });
        if (firstCanMove) void queryClient.invalidateQueries({ queryKey: rhythmKeys.firstDay, refetchType: focused ? 'active' : 'none' });
        if (focused) void queryClient.invalidateQueries({ queryKey: rhythmKeys.range(start, end), refetchType: 'active' });
      }),
    [queryClient, focused, start, end, firstCanMove]
  );
}

/**
 * A "not prayed" status id, from the statuses already on the device (no
 * request of its own). Watches the statuses query, so statuses that arrive
 * after the first render (an offline start with none saved) are used at once.
 */
export function useIsMissed(): (statusId: string) => boolean {
  const { data } = useQuery<PrayerStatusRef[]>({ queryKey: trackingPrayerKeys.statuses, queryFn: skipToken });
  return useCallback(
    (statusId: string) => {
      const list = data ?? savedStatuses() ?? [];
      return list.find((s) => s.id === statusId)?.name === 'MISSED';
    },
    [data]
  );
}

// ── Writes sent from this device ───────────────────────────────────────────

/**
 * Creates this device sent lately, with when they were sent. Once a write is
 * sent it leaves the queue, but the range on screen holds it only once a read
 * asked for after the send comes back. Until then (and for as long as that
 * read fails) the write stays laid over the calendar, so a day logged here
 * never goes lighter for the length of a request (review-m6 note 1).
 */
interface SentWrite {
  entry: QueuedMutation;
  sentAt: number;
}

/** A day of sends is far more than any read takes; the list stays short. */
const SENT_KEEP_MS = 86_400_000;
const SENT_KEEP = 200;

let sent: readonly SentWrite[] = [];
const sentListeners = new Set<() => void>();
const tellSent = () => sentListeners.forEach((l) => l());

outbox.subscribe((e) => {
  if (e.type === 'sent' && (e.entry.method === 'POST' || e.entry.kind === ROUTINE_DAY)) {
    const now = Date.now();
    sent = [...sent.filter((w) => now - w.sentAt < SENT_KEEP_MS), { entry: e.entry, sentAt: now }].slice(-SENT_KEEP);
    tellSent();
  } else if (e.type === 'reset' && sent.length) {
    // Signed out, or the queue was cleared: nothing of the last account carries over
    sent = [];
    tellSent();
  }
});

/** Creates sent from this device lately, kept current. */
export function useSentWrites(): readonly SentWrite[] {
  const [list, setList] = useState(sent);
  useEffect(() => {
    const update = () => setList(sent);
    update();
    sentListeners.add(update);
    return () => {
      sentListeners.delete(update);
    };
  }, []);
  return list;
}

/**
 * What to lay over a range's answer: the writes still queued, and those sent
 * at or after the moment the answer on screen was asked for (it can't hold
 * them yet). Call it beside useRangeInsights for the same range, whose new
 * answers re-render the caller and so move the moment on.
 */
export function useUnseenWrites(start: Day, end: Day): readonly QueuedMutation[] {
  const queued = useQueuedWrites();
  const recent = useSentWrites();
  const askedAt = answerAskedAt(start, end);
  return useMemo(() => {
    const late = recent.filter((w) => w.sentAt >= askedAt).map((w) => w.entry);
    if (late.length === 0) return queued;
    const ids = new Set(queued.map((q) => q.id));
    // In the order they were made: what is still queued has the last word
    return [...late.filter((w) => !ids.has(w.id)), ...queued];
  }, [queued, recent, askedAt]);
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
