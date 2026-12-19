import { request } from './client';

/**
 * Rhythm (flows/15): GET /tracking/summary/insights?startDate&endDate, the
 * calendars and every report total for a range in one call (at most 366
 * days). Shape and counting rules in `schemas.ts` (`rangeInsights`).
 */
export type { InsightArea, RangeInsights } from './schemas';

export const rhythmApi = {
  insights: (startDate: string, endDate: string) => request('GET /tracking/summary/insights', { query: { startDate, endDate } }),
};

export const rhythmKeys = {
  /**
   * Under the day summaries' prefix, so a write that refreshes every summary
   * (`trackingSummaryKeys.all`) refreshes these too.
   */
  all: ['tracking', 'summary', 'insights'] as const,
  range: (startDate: string, endDate: string) => ['tracking', 'summary', 'insights', startDate, endDate] as const,
};
