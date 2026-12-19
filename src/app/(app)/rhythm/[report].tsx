import { Redirect, useLocalSearchParams } from 'expo-router';
import { isReportId } from '@/features/rhythm/areas';
import { isDay, rangeLength } from '@/features/rhythm/dates';
import { useRhythmToday } from '@/features/rhythm/queries';
import { MAX_RANGE_DAYS, PERIODS, resolveRange, type Period } from '@/features/rhythm/ranges';
import { ReportScreen } from '@/features/rhythm/ui/ReportScreen';

/**
 * RH-Report-*: /rhythm/prayer?period=month&from=2026-12-01&to=2026-12-14, a
 * focused screen over the tabs. A link without good dates opens on this month
 * so far; an unknown report goes back to Rhythm.
 */
export default function RhythmReport() {
  const params = useLocalSearchParams<{ report?: string; period?: string; from?: string; to?: string }>();
  const today = useRhythmToday();
  if (!isReportId(params.report)) return <Redirect href="/rhythm" />;
  const period: Period = PERIODS.some((p) => p.value === params.period) ? (params.period as Period) : 'custom';
  const good =
    isDay(params.from) && isDay(params.to) && params.from <= params.to && params.to <= today && rangeLength(params.from, params.to) <= MAX_RANGE_DAYS;
  if (good) return <ReportScreen report={params.report} period={period} from={params.from as string} to={params.to as string} />;
  const month = resolveRange({ period: 'month', offset: 0, custom: null }, today);
  return <ReportScreen report={params.report} period="month" from={month.start} to={month.through} />;
}
