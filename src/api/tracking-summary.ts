import { api } from './client';
import type { DailyPrayerLog } from './tracking-prayers';

/**
 * GET /tracking/summary?date=: every log for one day from all 14 tracking
 * lists in one call (api note 55), each item in its own list's GET shape.
 * Only the fields Today reads are typed; the rest pass through.
 */
interface Named {
  id: string;
  name: string;
}

export interface DaySummary {
  date: string;
  dailyPrayers: DailyPrayerLog[];
  otherPrayers: { id: string; rakahs?: number | null; otherPrayerType?: Named | null }[];
  quran: { id: string; surahName: string; surahNumber: number; versesCount: number }[];
  dhikr: { id: string; count: number; dhikrType?: Named | null }[];
  fasting: { id: string; fastingType?: Named | null }[];
  charity: { id: string; charityType?: Named | null }[];
  islamicStudy: { id: string; durationMins: number; subject?: Named | null }[];
  skills: { id: string; skill?: Named | null }[];
  fitness: { id: string; quantity: number; quantityUnit?: string | null; fitnessActivity?: Named | null }[];
  nutrition: { id: string; nutritionFood?: Named | null }[];
  sleep: { id: string; bedtime: string; wakeupTime: string }[];
  fitrahPractices: { id: string; practices?: { practice?: Named | null }[] }[];
  tasks: { id: string; title: string }[];
  /** Holds whose range covers the day. */
  intentions: { id: string; intentionId: string; intention?: Named | null }[];
}

export interface DaysSummary {
  startDate: string;
  endDate: string;
  days: { date: string; total: number; counts: Record<string, number> }[];
}

export const trackingSummaryApi = {
  day: (date: string) => api.get<DaySummary>('/tracking/summary', { params: { date } }),
  /** Days with at least one entry in the range (at most 366 days). */
  days: (startDate: string, endDate: string) => api.get<DaysSummary>('/tracking/summary/days', { params: { startDate, endDate } }),
};

export const trackingSummaryKeys = {
  /** Invalidating this refreshes every day summary and the day counts. */
  all: ['tracking', 'summary'] as const,
  day: (date: string) => ['tracking', 'summary', date] as const,
  days: (startDate: string, endDate: string) => ['tracking', 'summary', 'days', startDate, endDate] as const,
};
