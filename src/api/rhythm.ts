import { request } from './client';

/**
 * Rhythm (flows/15): GET /tracking/summary/insights?startDate&endDate, the
 * calendars and every report total for a range in one call (at most 366
 * days). Shape and counting rules in `schemas.ts` (`rangeInsights`).
 */
export type { InsightArea, RangeInsights } from './schemas';

export const rhythmApi = {
  /** `today` (the phone's) decides whether today counts as a day of the routine yet: it does once it is kept. */
  insights: (startDate: string, endDate: string, today: string) => request('GET /tracking/summary/insights', { query: { startDate, endDate, today } }),
  firstDay: () => request('GET /tracking/summary/first-day'),
};

export const rhythmKeys = {
  /**
   * Under the day summaries' prefix, so a write that refreshes every summary
   * (`trackingSummaryKeys.all`) refreshes these too.
   */
  all: ['tracking', 'summary', 'insights'] as const,
  firstDay: ['tracking', 'first-day'] as const,
  range: (startDate: string, endDate: string) => ['tracking', 'summary', 'insights', startDate, endDate] as const,
};
