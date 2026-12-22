import { useEffect, useMemo, useRef } from 'react';
import { AppState } from 'react-native';
import type { User } from '@/api/types';
import { usePrayerTimesConfig, useTodayTimes } from '@/features/prayer-times/queries';
import { useRoutine } from '@/features/routine/queries';
import { useDayForRoutine } from '@/features/routine/useDayForRoutine';
import { shiftDay } from '@/features/shared/dates';
import { usePrayerStatuses } from '@/features/shared/prayer-statuses';
import { usePendingLogs } from '@/features/today/DayPrayers';
import { localDay } from '@/features/today/date';
import { useDaySummary } from '@/features/today/queries';
import { useNow } from '@/features/today/useNow';
import { useAuthStore } from '@/store/auth';
import { native } from '../../../modules/reminders';
import { takeAnswers } from './answers';
import { memory, type Basis } from './memory';
import { doneOn } from './plan';
import { placeOf, schedule, unschedule } from './schedule';
import { forgetSettings, useReminderSettings } from './settings';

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
  useEffect(() => {
    if (loaded && userId && !on) void unschedule();
  }, [loaded, userId, on]);
  // Signing out takes them away; deleting the account takes the choices made here too
  useEffect(
    () => () => {
      const { status, lastEmail } = useAuthStore.getState();
      if (!userId || status !== 'signedOut') return;
      void unschedule();
      memory.forget(userId);
      if (lastEmail === null) forgetSettings(userId);
    },
    [userId]
  );
  return native && user && loaded && on ? <Planner user={user} /> : null;
}

function Planner({ user }: { user: User }) {
  const now = useNow();
  const day = localDay(now);
  const settings = useReminderSettings((s) => s.settings);
  const config = usePrayerTimesConfig();
  const times = useTodayTimes();
  const routine = useRoutine();
  // An answer is logged with a status, so it has to be on the phone before the first one
  usePrayerStatuses();
  const summary = useDaySummary(day);
  const known = summary.data !== undefined;
  const pendingPrayers = usePendingLogs(day, known);
  const onDay = useDayForRoutine(day, summary.data);
  const today = useMemo(() => (known ? onDay : { ...onDay, dailyPrayers: pendingPrayers }), [known, onDay, pendingPrayers]);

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
    const yesterday = shiftDay(day, -1);
    // What this phone knew is kept where the day can't be read now, and yesterday's either way
    const kept = (before?.done ?? []).filter((key) => (known ? key.startsWith(yesterday) : key.slice(0, 10) >= yesterday));
    return {
      place: placeOf(user),
      config: config.data ?? before?.config ?? null,
      times: times.data ?? before?.times ?? null,
      routine: items,
      // Kept on the phone, so only what a habit is counted from
      today: { ...today, skills: [], nutrition: [], sleep: [], fitrahPractices: [], tasks: [], intentions: [] },
      done: [...new Set([...kept, ...doneOn(day, today, items)])],
    };
  }, [user, day, known, today, routine.data, config.data, times.data]);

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
