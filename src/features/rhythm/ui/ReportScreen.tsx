import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { BarList } from '@/components/ui/BarList';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { StatCard } from '@/components/ui/StatCard';
import { Text } from '@/components/ui/Text';
import { OwnRhythm } from '@/features/own/ui/OwnRhythm';
import { useDelayed } from '@/features/shared/useDelayed';
import { goBackOr } from '@/features/navigation';
import { checkConnection, useSyncStatus } from '@/sync';
import { makeStyles } from '@/theme';
import { REPORTS, type ReportId } from '../areas';
import type { Day } from '../dates';
import { useFirstDay, useRangeInsights, useRhythmFreshness, useRhythmToday } from '../queries';
import type { CustomRange, Period } from '../ranges';
import { buildReport, reportRangeWords } from '../reports';
import { CustomRangeSheet } from './CustomRangeSheet';
import { OfflineCopyNotice, RangeLine, RangeLoadNotice, RhythmSkeleton, StatPair } from './parts';

/** Which report has a part of the app, for the lists that stand in it. */
const REPORT_OF: Record<string, ReportId> = { salah: 'prayer', quran: 'quran', dhikr: 'worship', fasting: 'worship', giving: 'worship', study: 'growth', skills: 'growth', health: 'health' };

export interface ReportScreenProps {
  report: ReportId;
  period: Period;
  from: Day;
  to: Day;
}

/**
 * RH-Report-prayer, -quran, -worship, -growth, -health and -tasks: a range's
 * totals for one part of life, read from the same answer as the Rhythm
 * screen (so it opens at once). Counts only what was logged.
 */
export function ReportScreen({ report, period, from, to }: ReportScreenProps) {
  const styles = useStyles();
  const today = useRhythmToday();
  const firstDay = useFirstDay();
  const [changing, setChanging] = useState(false);
  const query = useRangeInsights(from, to);
  useRhythmFreshness(from, to);
  const syncState = useSyncStatus((s) => s.state);
  const data = query.data;
  const range = useMemo(() => ({ period, start: from, end: to, through: to }), [period, from, to]);
  const built = useMemo(() => (data ? buildReport(report, data, range, today, firstDay) : null), [data, report, range, today, firstDay]);

  // A list the person put in a part of the app is in that part's report too
  const lists = data?.own?.filter((l) => l.place && REPORT_OF[l.place] === report) ?? [];

  const firstLoad = !data && query.isPending && query.fetchStatus === 'fetching';
  const showSkeleton = useDelayed(firstLoad);
  const retry = () => {
    void checkConnection();
    void query.refetch();
  };
  const initial: CustomRange = { preset: 'pick', start: from, end: to };

  return (
    <>
      <SettingsScreen backLabel="Rhythm" onBack={() => goBackOr('/rhythm')} title={REPORTS[report].title}>
        <RangeLine quiet words={reportRangeWords(range, today)} onChange={() => setChanging(true)} />
        {data && syncState === 'offline' ? <OfflineCopyNotice /> : null}
        {showSkeleton ? <RhythmSkeleton calendarHeight={96} /> : null}
        {!data && query.isError ? <RangeLoadNotice kind="failed" error={query.error} onRetry={retry} /> : null}
        {!data && query.fetchStatus === 'paused' ? <RangeLoadNotice kind="offline" onRetry={retry} /> : null}
        {built ? (
          <>
            {built.leadStat ? <StatCard value={built.leadStat.value} label={built.leadStat.label} /> : null}
            <View style={built.leadStat ? styles.underLead : undefined}>
              <StatPair stats={built.stats} />
            </View>
            {built.empty && lists.length ? null : built.empty ? (
              <EmptyState icon={REPORTS[report].icon} title="Nothing logged on these dates">
                This fills in as you log. Days with nothing logged aren’t counted against anything.
              </EmptyState>
            ) : (
              built.blocks.map((b) =>
                b.kind === 'bars' ? (
                  <Card key={b.title} overline={b.overline} title={b.title}>
                    <BarList label={b.title} items={b.items} />
                  </Card>
                ) : (
                  <ListGroup key={b.title} title={b.title} footer={b.footer}>
                    {b.rows.map((r) => (
                      <ListRow
                        key={r.key}
                        icon={r.icon}
                        title={r.title}
                        subtitle={r.subtitle}
                        value={r.value}
                        chevron={!!r.href}
                        onPress={r.href ? () => router.push(r.href!) : undefined}
                      />
                    ))}
                  </ListGroup>
                )
              )
            )}
            {lists.length ? <OwnRhythm lists={lists} from={firstDay && firstDay > from ? firstDay : from} to={to} today={today} /> : null}
            {built.note && !built.empty ? (
              <Text variant="caption" color="inkMuted">
                {built.note}
              </Text>
            ) : null}
          </>
        ) : null}
      </SettingsScreen>
      <CustomRangeSheet
        visible={changing}
        initial={initial}
        today={today}
        firstDay={firstDay}
        onApply={(r) => {
          setChanging(false);
          router.setParams({ period: 'custom', from: r.start, to: r.end });
        }}
        onClose={() => setChanging(false)}
      />
    </>
  );
}

const useStyles = makeStyles((t) => ({
  // RH-Report-worship: the pair sits space-3 under the full-width card, not space-6
  underLead: { marginTop: t.space[3] - t.space[6] },
}));
