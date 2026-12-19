import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { BarList } from '@/components/ui/BarList';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Notice } from '@/components/ui/Notice';
import { StatCard } from '@/components/ui/StatCard';
import { Text } from '@/components/ui/Text';
import { useDelayed } from '@/features/growth/shared/useDelayed';
import { goBackOr } from '@/features/navigation';
import { LoadError } from '@/features/shared/LoadError';
import { isWakingError } from '@/features/shared/server-waking';
import { checkConnection, useSyncStatus } from '@/sync';
import { makeStyles } from '@/theme';
import { REPORTS, type ReportId } from '../areas';
import type { Day } from '../dates';
import { useRangeInsights, useRhythmFreshness, useRhythmToday } from '../queries';
import type { CustomRange, Period } from '../ranges';
import { buildReport, reportRangeWords } from '../reports';
import { CustomRangeSheet } from './CustomRangeSheet';
import { RhythmSkeleton, RangeLine, StatPair } from './parts';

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
  const [changing, setChanging] = useState(false);
  const query = useRangeInsights(from, to);
  useRhythmFreshness(from, to);
  const syncState = useSyncStatus((s) => s.state);
  const data = query.data;
  const range = useMemo(() => ({ period, start: from, end: to, through: to }), [period, from, to]);
  const built = useMemo(() => (data ? buildReport(report, data, range, today) : null), [data, report, range, today]);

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
        {data && syncState === 'offline' ? (
          <Notice title="You’re offline" icon="alert">
            Showing what’s on this device. Days logged on another phone show up once you’re back online.
          </Notice>
        ) : null}
        {showSkeleton ? <RhythmSkeleton calendarHeight={96} /> : null}
        {!data && query.isError ? (
          isWakingError(query.error) ? (
            <LoadError error={query.error} onRetry={retry} />
          ) : (
            <Notice title="Couldn’t load these dates" icon="alert" actionLabel="Try again" onAction={retry}>
              Your entries are safe. This is only about showing them here.
            </Notice>
          )
        ) : null}
        {!data && query.fetchStatus === 'paused' ? (
          <Notice title="You’re offline" icon="alert" actionLabel="Try again" onAction={retry}>
            These dates haven’t been opened on this device yet. They show up once you’re back online.
          </Notice>
        ) : null}
        {built ? (
          <>
            {built.leadStat ? <StatCard value={built.leadStat.value} label={built.leadStat.label} /> : null}
            <View style={built.leadStat ? styles.underLead : undefined}>
              <StatPair stats={built.stats} />
            </View>
            {built.empty ? (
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
                        onPress={r.href ? () => router.push(r.href as never) : undefined}
                      />
                    ))}
                  </ListGroup>
                )
              )
            )}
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
