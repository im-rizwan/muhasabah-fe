import { router, type Href } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { ProfileButton } from '@/components/layout/ProfileButton';
import { useScreenInsets } from '@/components/layout/screen-insets';
import { useTabBarInset } from '@/components/layout/tab-bar-inset';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Notice } from '@/components/ui/Notice';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Text } from '@/components/ui/Text';
import { useDelayed } from '@/features/growth/shared/useDelayed';
import { LoadError } from '@/features/shared/LoadError';
import { isWakingError } from '@/features/shared/server-waking';
import { useAuthStore } from '@/store/auth';
import { checkConnection, useSyncStatus } from '@/sync';
import { makeStyles } from '@/theme';
import { areaInfo, type Filter, type ReportId } from '../areas';
import type { Day } from '../dates';
import { pendingCount, withPending } from '../pending';
import { useIsMissed, useJoinDay, useRangeInsights, useRhythmFreshness, useRhythmToday, useUnseenWrites } from '../queries';
import {
  canGoEarlier,
  canGoLater,
  PERIODS,
  presetRange,
  resolveRange,
  scrollsSideways,
  type CustomRange,
  type Period,
  type Range,
  type RangeChoice,
} from '../ranges';
import { filterNote, filterReportRow, lookCloser, overviewStats, unsentNote, weekTotals } from '../reports';
import { calendarSummary, dayMap, daysLogged, dayStates, EMPTY_SUMMARY, type InsightDay } from '../shades';
import { CustomRangeSheet } from './CustomRangeSheet';
import { DaySheet } from './DaySheet';
import { AreaChips, RangeLine, RangeNav, RhythmSkeleton, ShadesLink, StatPair } from './parts';
import { RangeCalendar } from './RangeCalendar';
import { ShadesSheet } from './ShadesSheet';
import { WeekGrid } from './WeekGrid';

const NO_DAYS: readonly InsightDay[] = [];

/** Where "Look closer" goes: the report for the same range (/rhythm/prayer?…). */
export function reportHref(report: ReportId, range: Pick<Range, 'period' | 'start' | 'through'>): Href {
  return `/rhythm/${report}?period=${range.period}&from=${range.start}&to=${range.through}` as Href;
}

/**
 * The Rhythm tab (flows/15): a week, a month, the last 3 months or chosen
 * dates as soft squares, how the shades work, the range's totals and the
 * reports. Built from one call per range (GET /tracking/summary/insights),
 * kept on the device for opening offline, with this device's unsent logs
 * laid over it.
 */
export function RhythmScreen() {
  const styles = useStyles();
  const insets = useScreenInsets();
  const tabBar = useTabBarInset();
  const today = useRhythmToday();
  const joinDay = useJoinDay();
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const isMissed = useIsMissed();
  const syncState = useSyncStatus((s) => s.state);

  const [choice, setChoice] = useState<RangeChoice>({ period: 'month', offset: 0, custom: null });
  const [filter, setFilter] = useState<Filter>('all');
  const [sheet, setSheet] = useState<'custom' | 'shades' | null>(null);
  const [openDay, setOpenDay] = useState<Day | null>(null);

  const range = useMemo(() => resolveRange(choice, today), [choice, today]);
  const query = useRangeInsights(range.start, range.through);
  useRhythmFreshness(range.start, range.through);
  const data = query.data;
  const unseen = useUnseenWrites(range.start, range.through);

  // withPending hands back the answer's own list when nothing of this device's falls in the range,
  // so the map (and every square under it) is only rebuilt when a day really changes
  const overlaid = useMemo(
    () => withPending(data?.days ?? NO_DAYS, unseen, range.start, range.through, isMissed, userId),
    [data, unseen, range.start, range.through, isMissed, userId]
  );
  const days = useMemo(() => dayMap(overlaid), [overlaid]);
  // Entries the calendar shows that the server's totals don't hold yet
  const unsent = useMemo(
    () => pendingCount(unseen, range.start, range.through, isMissed, userId),
    [unseen, range.start, range.through, isMissed, userId]
  );
  const states = useMemo(() => dayStates(range.start, range.end, days, filter, today, joinDay), [range.start, range.end, days, filter, today, joinDay]);
  const logged = useMemo(() => daysLogged(states), [states]);
  const anyLogged = days.size > 0;

  const firstLoad = !data && query.isPending && query.fetchStatus === 'fetching';
  const showSkeleton = useDelayed(firstLoad);
  const offlineNoCopy = !data && query.fetchStatus === 'paused';
  const failed = !data && query.isError;
  const isWeek = range.period === 'week';
  // Only an account whose first day is known and in view is new; a quiet range of an older account keeps its calendar
  const newAccount = !!data && !anyLogged && joinDay !== null && !canGoEarlier(range, joinDay, today) && range.period !== 'custom';

  const choosePeriod = useCallback(
    (period: Period) => {
      // Custom opens the sheet; the range on screen stays until dates are chosen (Cancel leaves it)
      if (period === 'custom') {
        setSheet('custom');
        return;
      }
      setChoice({ period, offset: 0, custom: choice.custom });
    },
    [choice.custom]
  );

  const step = (by: number) => setChoice((c) => ({ ...c, offset: Math.min(0, c.offset + by) }));
  const open = (report: ReportId) => router.push(reportHref(report, range));
  const retry = () => {
    void checkConnection();
    void query.refetch();
  };

  const customInitial: CustomRange = choice.custom ?? presetRange('m3', today);

  return (
    <>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingTop: insets.top, paddingBottom: tabBar.bottom }]}
      >
        <View style={styles.header}>
          <Text variant="title1" accessibilityRole="header" style={styles.title}>
            Rhythm
          </Text>
          <ProfileButton />
        </View>
        <SegmentedControl block label="Period" options={PERIODS} value={sheet === 'custom' ? 'custom' : choice.period} onChange={choosePeriod} />
        {!isWeek && !newAccount ? <AreaChips value={filter} onChange={setFilter} /> : null}
        {range.period === 'custom' ? (
          <RangeLine words={range.heading} onChange={() => setSheet('custom')} />
        ) : (
          <RangeNav
            heading={range.heading}
            canEarlier={canGoEarlier(range, joinDay, today)}
            canLater={canGoLater(choice)}
            onEarlier={() => step(-1)}
            onLater={() => step(1)}
          />
        )}

        {data && syncState === 'offline' ? (
          <Notice title="You’re offline" icon="alert">
            Showing what’s on this device. Days logged on another phone show up once you’re back online.
          </Notice>
        ) : null}

        {showSkeleton ? <RhythmSkeleton /> : null}

        {failed && isWakingError(query.error) ? <LoadError error={query.error} onRetry={retry} /> : null}
        {failed && !isWakingError(query.error) ? (
          <>
            <Notice title="Couldn’t load these dates" icon="alert" actionLabel="Try again" onAction={retry}>
              Your entries are safe. This is only about showing them here.
            </Notice>
            <EmptyState icon="rhythm" title="Nothing to show right now">
              Try a shorter range, or try again in a moment.
            </EmptyState>
          </>
        ) : null}
        {offlineNoCopy ? (
          <>
            <Notice title="You’re offline" icon="alert" actionLabel="Try again" onAction={retry}>
              These dates haven’t been opened on this device yet. They show up once you’re back online.
            </Notice>
            <EmptyState icon="rhythm" title="Nothing to show right now">
              Try again once you’re back online.
            </EmptyState>
          </>
        ) : null}

        {data && newAccount ? (
          <>
            <EmptyState icon="rhythm" title="Nothing to look back on yet">
              Log a prayer or anything else on Today, and your days start to fill in here.
            </EmptyState>
            <Button variant="primary" size="lg" block onPress={() => router.navigate('/today')}>
              Go to Today
            </Button>
            <RangeCalendar
              overline={range.overline}
              title={range.title}
              summary={EMPTY_SUMMARY}
              states={states}
              filter="all"
              days={days}
              today={today}
              scrolls={false}
              onDayPress={setOpenDay}
            />
          </>
        ) : null}

        {data && !newAccount && isWeek ? (
          <>
            <WeekGrid states={states} days={days} today={today} words={range.heading} onDayPress={setOpenDay} />
            <ShadesLink onPress={() => setSheet('shades')} />
            <ListGroup title={choice.offset === 0 ? 'This week' : 'That week'} footer={unsent > 0 ? unsentNote('week') : undefined}>
              {weekTotals(data).map((row) => (
                <ListRow key={row.title} icon={row.icon} title={row.title} value={row.value} />
              ))}
            </ListGroup>
          </>
        ) : null}

        {data && !newAccount && !isWeek ? (
          <Overview
            range={range}
            filter={filter}
            states={states}
            logged={logged}
            anyLogged={anyLogged}
            today={today}
            joinDay={joinDay}
            data={data}
            days={days}
            unsent={unsent}
            onDayPress={setOpenDay}
            onShades={() => setSheet('shades')}
            onReport={open}
          />
        ) : null}
      </ScrollView>

      <ShadesSheet visible={sheet === 'shades'} onClose={() => setSheet(null)} />
      <CustomRangeSheet
        visible={sheet === 'custom'}
        initial={customInitial}
        today={today}
        onApply={(custom) => {
          setChoice({ period: 'custom', offset: 0, custom });
          setSheet(null);
        }}
        onClose={() => setSheet(null)}
      />
      <DaySheet day={openDay} entry={openDay ? days.get(openDay) : undefined} today={today} onClose={() => setOpenDay(null)} />
    </>
  );
}

interface OverviewProps {
  range: Range;
  filter: Filter;
  states: ReturnType<typeof dayStates>;
  logged: number;
  anyLogged: boolean;
  today: Day;
  joinDay: Day | null;
  data: NonNullable<ReturnType<typeof useRangeInsights>['data']>;
  days: ReturnType<typeof dayMap>;
  /** Entries on this device the totals don't hold yet. */
  unsent: number;
  onDayPress: (day: Day) => void;
  onShades: () => void;
  onReport: (report: ReportId) => void;
}

/** RH-Month, RH-Quarter, RH-Year and RH-Filter-prayer: the calendar, then the totals and the reports. */
function Overview({ range, filter, states, logged, anyLogged, today, joinDay, data, days, unsent, onDayPress, onShades, onReport }: OverviewProps) {
  const scrolls = scrollsSideways(range);
  const stats = useMemo(() => overviewStats(data, days, range, filter, today, joinDay), [data, days, range, filter, today, joinDay]);
  // A month or less shows each report's totals (RH-Month); longer ranges their names only (RH-Quarter)
  const rows = useMemo(() => (filter === 'all' ? lookCloser(data, states.length <= 31) : [filterReportRow(filter)]), [data, filter, states.length]);
  return (
    <>
      <RangeCalendar
        overline={filter === 'all' ? range.overline : areaInfo(filter).label}
        title={range.title}
        summary={anyLogged ? calendarSummary(filter, logged) : EMPTY_SUMMARY}
        states={states}
        filter={filter}
        days={days}
        today={today}
        scrolls={scrolls}
        onDayPress={onDayPress}
      />
      {scrolls ? (
        <Text variant="caption" color="inkMuted">
          {range.preset === 'year'
            ? 'Swipe sideways to see the whole year. It opens on the most recent weeks.'
            : 'Swipe sideways to see every week. It opens on the most recent weeks.'}
        </Text>
      ) : filter === 'all' ? (
        <ShadesLink onPress={onShades} />
      ) : (
        <Text variant="caption" color="inkMuted">
          {filterNote(filter)}
        </Text>
      )}
      {anyLogged ? (
        <>
          <StatPair stats={stats} />
          {unsent > 0 ? (
            <Text variant="caption" color="inkMuted">
              {unsentNote('overview', stats)}
            </Text>
          ) : null}
          <ListGroup title="Look closer">
            {rows.map((r) => (
              <ListRow key={r.report} icon={r.icon} title={r.title} subtitle={r.subtitle} chevron onPress={() => onReport(r.report)} />
            ))}
          </ListGroup>
        </>
      ) : null}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  scroll: { flex: 1, backgroundColor: t.colors.canvas },
  content: { paddingHorizontal: t.space[5], gap: t.space[6] },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[3], minHeight: t.size.targetMin },
  title: { flex: 1 },
}));
