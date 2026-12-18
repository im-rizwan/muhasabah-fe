import { request } from './client';

/**
 * GET /tracking/summary?date=: every log for one day from all 14 tracking
 * lists in one call (api note 55); GET /tracking/summary/days: how many
 * entries each day of a range has. Shapes in `schemas.ts`.
 */
export type { DaySummary, DaysSummary } from './schemas';

export const trackingSummaryApi = {
  day: (date: string) => request('GET /tracking/summary', { query: { date } }),
  /** Days with at least one entry in the range (at most 366 days). */
  days: (startDate: string, endDate: string) => request('GET /tracking/summary/days', { query: { startDate, endDate } }),
};

export const trackingSummaryKeys = {
  /** Invalidating this refreshes every day summary and the day counts. */
  all: ['tracking', 'summary'] as const,
  day: (date: string) => ['tracking', 'summary', date] as const,
  days: (startDate: string, endDate: string) => ['tracking', 'summary', 'days', startDate, endDate] as const,
};
