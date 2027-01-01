import { useEffect, useMemo, useRef } from 'react';
import { AppState } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { trackingPrayerKeys, trackingPrayersApi } from '@/api/tracking-prayers';
import type { RoutineKind } from '@/api/routine';
import type { User } from '@/api/types';
import { usePrayerTimesConfig, useTodayTimes } from '@/features/prayer-times/queries';
import { useCalendar, useRoutine } from '@/features/routine/queries';
import { useDayForRoutine } from '@/features/routine/useDayForRoutine';
import { useOwnLists } from '@/features/own/queries';
import { shiftDay } from '@/features/shared/dates';
import { usePrayerStatuses } from '@/features/shared/prayer-statuses';
import { usePendingLogs } from '@/features/today/DayPrayers';
import { localDay } from '@/features/today/date';
import { logsBySlot, type Slot } from '@/features/today/prayers';
import { useDaySummary, usePrayerLocations } from '@/features/today/queries';
import { useNow } from '@/features/today/useNow';
import { useAuthStore } from '@/store/auth';
import { native } from '../../../modules/reminders';
import { takeAnswers } from './answers';
import { ownDoneOn, thingsToRemind } from './own';
import { memory, type Basis } from './memory';
import { doneOn, prayerKey } from './plan';
import { placeOf, placesFrom, schedule, unschedule } from './schedule';
import { useReminderSettings } from './settings';
import { useMeetOthers } from './useShared';

/** Long enough for a burst of changes (a day loading, five taps in a row) to become one plan. */
const SETTLE_MS = 400;

/**
 * Keeps the phone's reminders in step with the app, while someone is signed
 * in: takes the answers given on them, and plans the coming days again when a
 * log, the routine, the prayer times or a setting changes. Draws nothing.
 */
export function ReminderSync() {
  const user = useAuthStore((s) => (s.status === 'signedIn' ? s.user : null));
  const userId = user?.id ?? null;
  const loaded = useReminderSettings((s) => s.userId === userId);
  const on = useReminderSettings((s) => s.settings.on);
  useEffect(() => useReminderSettings.getState().load(userId), [userId]);
  useMeetOthers(userId);
  useEffect(() => {
    if (loaded && userId && !on) void unschedule();
  }, [loaded, userId, on]);
  return native && user && loaded && on ? <Planner user={user} /> : null;
}

/** Nobody is signed in, whichever way that came: the phone has nothing to remind anyone of. Asked in the root layout, which is always there. */
export function useNoRemindersSignedOut(): void {
  const out = useAuthStore((s) => s.status === 'signedOut');
  useEffect(() => {
    if (!out) return;
    void unschedule();
    // How someone wants to be reminded is read again at the next sign-in
    useReminderSettings.getState().load(null);
  }, [out]);
}

function Planner({ user }: { user: User }) {
  const now = useNow();
  const day = localDay(now);
  const settings = useReminderSettings((s) => s.settings);
  const config = usePrayerTimesConfig();
  const times = useTodayTimes();
  const routine = useRoutine();
  const calendar = useCalendar();
  const lists = useOwnLists().data;
  // An answer is logged with a status, so it has to be on the phone before the first one
  usePrayerStatuses();
  // And where, from the list of places
  const locations = usePrayerLocations();
  const summary = useDaySummary(day);
  const known = summary.data !== undefined;
  const pendingPrayers = usePendingLogs(day, known);
  const onDay = useDayForRoutine(day, summary.data);
  const today = useMemo(() => (known ? onDay : { ...onDay, dailyPrayers: pendingPrayers }), [known, onDay, pendingPrayers]);

  // Last night's Isha may be asked about in the morning, and logged since: read again until noon
  const yesterday = shiftDay(day, -1);
  const last = useQuery({ queryKey: trackingPrayerKeys.daily(yesterday), queryFn: () => trackingPrayersApi.daily(yesterday), enabled: now.getHours() < 12 });
  const lastPending = usePendingLogs(yesterday, last.data !== undefined);
  const lastLogs = last.data?.items ?? lastPending;

  // Opening the app counts as an answer, and so does coming back to it
  useEffect(() => {
    const here = () => {
      void native?.engaged();
      void takeAnswers(user.id);
    };
    here();
    const sub = AppState.addEventListener('change', (state) => state === 'active' && here());
    return () => sub.remove();
  }, [user.id]);

  const basis = useMemo((): Basis => {
    const before = memory.basis(user.id);
    const items = routine.data ?? before?.routine ?? [];
    // What this phone knew is kept where a day can't be read now, and yesterday's habits either way
    const kept = (before?.done ?? []).filter((key) => (key.startsWith(yesterday) ? !last.data || /\/(habit|own)\//.test(key) : !known && key > yesterday));
    const lastNight = (Object.keys(logsBySlot(lastLogs, yesterday)) as Slot[]).map((slot) => prayerKey(yesterday, slot));
    const about = (kind: RoutineKind) => items.some((i) => i.kind === kind && !i.archivedAt);
    return {
      place: placeOf(user),
      config: config.data ?? before?.config ?? null,
      times: times.data ?? before?.times ?? null,
      routine: items,
      // Kept on the phone, so only what a habit is counted from
      today: {
        ...today, own: [], tasks: [], intentions: [],
        skills: about('SKILL') ? today.skills : [], nutrition: about('FOOD') ? today.nutrition : [], sleep: about('SLEEP') ? today.sleep : [], fitrahPractices: about('CARE') ? today.fitrahPractices : [],
      },
      own: lists ? thingsToRemind(lists) : (before?.own ?? []),
      excusedDays: calendar.data?.excused ?? before?.excusedDays ?? [],
      places: locations.data ? placesFrom(locations.data) : before?.places,
      done: [...new Set([...kept, ...lastNight, ...doneOn(day, today, items), ...ownDoneOn(day, today)])],
    };
  }, [user, day, yesterday, known, today, last.data, lastLogs, lists, routine.data, calendar.data, config.data, times.data, locations.data]);

  const latest = useRef({ user, settings, basis });
  latest.current = { user, settings, basis };
  useEffect(() => {
    const timer = setTimeout(() => {
      const { user: who, settings: how, basis: from } = latest.current;
      memory.setBasis(who.id, from);
      void schedule(who, how, from);
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [basis, settings, day]);

  return null;
}
