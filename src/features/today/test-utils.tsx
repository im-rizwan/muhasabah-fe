import { worshipApi } from '@/api/worship';
import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { PrayerTimesConfig, TodayPrayerTimes } from '@/api/prayer-times';
import { listsApi } from '@/api/lists';
import { queryClient } from '@/api/query-client';
import type { DailyPrayerLog, PrayerLocation, PrayerStatusRef } from '@/api/tracking-prayers';
import type { DaySummary } from '@/api/tracking-summary';
import { ownApi } from '@/api/own';
import { routineApi, type Goal, type RoutineItem } from '@/api/routine';
import type { User } from '@/api/types';
import { useToastStore } from '@/components/ui/Toast';
import { useAuthStore } from '@/store/auth';
import { outbox } from '@/sync';
import { markReachable } from '@/sync/connection';
import { ThemeProvider } from '@/theme';

/**
 * Screen tests only (never imported by the app): fixtures from the design's
 * Monday 14 December in Pune, and a render with the app's providers. Screens
 * read and write through the shared query client, as the outbox does.
 */

export const STATUSES: PrayerStatusRef[] = [
  { id: 's-on', name: 'PRAYED_ON_TIME' },
  { id: 's-late', name: 'PRAYED_LATE' },
  { id: 's-qada', name: 'QADA' },
  { id: 's-missed', name: 'MISSED' },
];

export const PLACES: PrayerLocation[] = [
  { id: 'p-home', name: 'Home', isDefault: true },
  { id: 'p-masjid', name: 'Masjid', isDefault: true },
  { id: 'p-work', name: 'Work', isDefault: true },
];

export const TIMES: TodayPrayerTimes = {
  date: '2026-12-14',
  fajr: '05:38',
  zuhr: '12:33',
  asr: '15:42',
  maghrib: '18:04',
  isha: '19:32',
  sunrise: '06:55',
  tomorrowFajr: '05:39',
  jumuah: null,
  timezone: 'Asia/Kolkata',
  stale: false,
  source: 'API',
};

export const CONFIG: PrayerTimesConfig = {
  id: 'c',
  calculationMode: 'AUTOMATIC',
  apiMethod: 'KARACHI',
  asrMethod: null,
  manualFajr: null,
  manualZuhr: null,
  manualAsr: null,
  manualMaghrib: null,
  manualIsha: null,
  fajrAdjustment: 2,
  zuhrAdjustment: 0,
  asrAdjustment: 0,
  maghribAdjustment: 0,
  ishaAdjustment: 10,
  lastFetchedAt: '2026-12-14T06:02:00',
};

export function dayLog(prayerName: DailyPrayerLog['prayerName'], statusId: string, extra: Partial<DailyPrayerLog> = {}): DailyPrayerLog {
  const status = STATUSES.find((s) => s.id === statusId)!;
  return { id: `log-${prayerName}`, prayerName, prayerStatusId: statusId, prayerStatus: status, date: '2026-12-14T00:00:00.000Z', ...extra };
}

export function summaryOf(date: string, extra: Partial<DaySummary> = {}): DaySummary {
  return {
    date,
    dailyPrayers: [],
    otherPrayers: [],
    quran: [],
    dhikr: [],
    fasting: [],
    charity: [],
    islamicStudy: [],
    skills: [],
    fitness: [],
    nutrition: [],
    sleep: [],
    fitrahPractices: [],
    tasks: [],
    intentions: [],
    ...extra,
  };
}

export const USER = {
  id: 'u1',
  email: 'aisha@example.com',
  displayName: 'Aisha',
  city: 'Pune',
  country: 'India',
  latitude: 18.52,
  longitude: 73.86,
  timezone: 'Asia/Kolkata',
  isOnboarded: true,
  isEmailVerified: true,
  isActive: true,
  createdAt: '2026-10-01T09:00:00.000Z',
} as unknown as User;

export function signIn(user: Partial<User> = {}) {
  useAuthStore.setState({ user: { ...USER, ...user } as User });
}

/** Answers the reads behind the routine and the goals: none of either, unless given. */
export function mockRoutine({ items = [] as RoutineItem[], goals = [] as Goal[] } = {}) {
  jest.spyOn(routineApi, 'items').mockResolvedValue(items);
  jest.spyOn(routineApi, 'goals').mockResolvedValue(goals);
  jest.spyOn(routineApi, 'calendar').mockResolvedValue({ versions: [], switches: [], excused: [] });
  jest.spyOn(listsApi, 'read').mockResolvedValue([]);
  jest.spyOn(ownApi, 'lists').mockResolvedValue([]);
  jest.spyOn(worshipApi, 'quranKept').mockResolvedValue({ places: [], marks: [], notes: [] });
}

export async function renderScreen(ui: ReactElement) {
  return await render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>{ui}</ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

export function resetScreenState() {
  // Stops the offline probe a test may have started
  markReachable();
  queryClient.clear();
  outbox.clear();
  useToastStore.setState({ current: null } as never);
  useAuthStore.setState({ user: null });
}

export const currentToast = () => useToastStore.getState().current;
