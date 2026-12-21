import { router, type Href } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Platform, View } from 'react-native';
import { TabScreen } from '@/components/layout/TabScreen';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Text } from '@/components/ui/Text';
import { useDelayed } from '@/features/shared/useDelayed';
import { useAuthStore } from '@/store/auth';
import { checkConnection, useSyncStatus } from '@/sync';
import { areaInfo, type Filter, type ReportId } from '../areas';
import type { Day } from '../dates';
import { pendingCount, withPending } from '../pending';
import { useIsMissed, useJoinDay, useRangeInsights, useRhythmFreshness, useQueuedWrites, useRhythmToday, useUnseenWrites } from '../queries';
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
import { useRhythmLayout } from '../layout';
import { calendarSummary, dayMap, daysLogged, dayStates, EMPTY_SUMMARY, type InsightDay } from '../shades';
import { CustomRangeSheet } from './CustomRangeSheet';
import { DaySheet } from './DaySheet';
import { AreaChips, OfflineCopyNotice, RangeLine, RangeLoadNotice, RangeNav, RhythmColumns, RhythmSkeleton, ShadesLink, StatPair } from './parts';
import { RangeCalendar } from './RangeCalendar';
import { ShadesSheet } from './ShadesSheet';
import { WeekGrid } from './WeekGrid';

const NO_DAYS: readonly InsightDay[] = [];

/** Where "Look closer" goes: the report for the same range (/rhythm/prayer?…). */
export function reportHref(report: ReportId, range: Pick<Range, 'period' | 'start' | 'through'>): Href {
  return `/rhythm/${report}?period=${range.period}&from=${range.start}&to=${range.through}` as const;
}

/**
 * The Rhythm tab (flows/15): a week, a month, the last 3 months or chosen
 * dates as soft squares, how the shades work, the range's totals and the
 * reports. Built from one call per range (GET /tracking/summary/insights),
 * kept on the device for opening offline, with this device's unsent logs
 * laid over it.
 */
export function RhythmScreen() {
  const today = useRhythmToday();
  const joinDay = useJoinDay();
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const isMissed = useIsMissed();
  const syncState = useSyncStatus((s) => s.state);

  const [choice, setChoice] = useState<RangeChoice>({ period: 'month', offset: 0, custom: null });
  const [filter, setFilter] = useState<Filter>('all');
  const [sheet, setSheet] = useState<'custom' | 'shades' | null>(null);
  const [openDay, setOpenDay] = useState<Day | null>(null);
  const look = useRhythmLayout();

  const range = useMemo(() => resolveRange(choice, today), [choice, today]);
  const query = useRangeInsights(range.start, range.through);
  useRhythmFreshness(range.start, range.through);
  const data = query.data;
  const unseen = useUnseenWrites(range.start, range.through);
  const queued = useQueuedWrites();

  // withPending hands back the answer's own list when nothing of this device's falls in the range,
  // so the map (and every square under it) is only rebuilt when a day really changes
  const overlaid = useMemo(
    () => withPending(data?.days ?? NO_DAYS, unseen, range.start, range.through, isMissed, userId),
    [data, unseen, range.start, range.through, isMissed, userId]
  );
  const days = useMemo(() => dayMap(overlaid), [overlaid]);
  // Entries still on this device that the calendar shows and the totals don't. Only the writes
  // still queued count: one already sent shows on the calendar until it is read back, but it isn't
  // "on this device" any more, and counting it would flash the note after every log made online
  const unsent = useMemo(
    () => pendingCount(queued, range.start, range.through, isMissed, userId),
    [queued, range.start, range.through, isMissed, userId]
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

  // The web's wide windows put the calendar beside its totals (layout.web.ts); a range that scrolls
  // sideways keeps the whole width. The two columns stay in place while a range loads, so the range's
  // line isn't drawn again and stepping through months keeps focus on Earlier
  const longRange = !isWeek && scrollsSideways(range);
  const columns = look.columns && !longRange && !newAccount;

  const nav =
    range.period === 'custom' ? (
      <RangeLine words={range.heading} onChange={() => setSheet('custom')} />
    ) : (
      <RangeNav
        heading={range.heading}
        canEarlier={canGoEarlier(range, joinDay, today)}
        canLater={canGoLater(choice)}
        onEarlier={() => step(-1)}
        onLater={() => step(1)}
      />
    );
  const switcher = <SegmentedControl block label="Period" options={PERIODS} value={sheet === 'custom' ? 'custom' : choice.period} onChange={choosePeriod} />;

  const notices = (
    <>
      {data && syncState === 'offline' ? <OfflineCopyNotice /> : null}
      {failed ? <RangeLoadNotice kind="failed" error={query.error} onRetry={retry} withEmpty /> : null}
      {offlineNoCopy ? <RangeLoadNotice kind="offline" onRetry={retry} withEmpty /> : null}
    </>
  );

  const week = data && !newAccount && isWeek;
  const overview = data && !newAccount && !isWeek;
  const overviewProps = overview
    ? { range, filter, states, logged, anyLogged, today, joinDay, data, days, unsent, maxCell: look.maxCell, onDayPress: setOpenDay, onShades: () => setSheet('shades'), onReport: open }
    : null;
  const calendar = overviewProps ? (
    <OverviewCalendar {...overviewProps} />
  ) : week ? (
    <>
      <WeekGrid states={states} days={days} today={today} words={range.heading} onDayPress={setOpenDay} />
      <ShadesLink onPress={() => setSheet('shades')} />
    </>
  ) : null;
  const totals = overviewProps ? (
    <OverviewTotals {...overviewProps} />
  ) : week ? (
    <ListGroup title={choice.offset === 0 ? 'This week' : 'That week'} footer={unsent > 0 ? unsentNote('week') : undefined}>
      {weekTotals(data).map((row) => (
        <ListRow key={row.title} icon={row.icon} title={row.title} value={row.value} />
      ))}
    </ListGroup>
  ) : null;

  return (
    <>
      <TabScreen webWidth="content"
        title="Rhythm"
        titleMinHeight
        gap={6}
        switcher={look.switcher ? <View style={look.switcher}>{switcher}</View> : switcher}
      >
        {!isWeek && !newAccount ? <AreaChips value={filter} onChange={setFilter} wrap={look.wrapChips} /> : null}

        {columns ? (
          <RhythmColumns
            head={nav}
            left={
              <>
                {notices}
                {showSkeleton ? <RhythmSkeleton part="calendar" /> : null}
                {calendar}
              </>
            }
            right={
              <>
                {showSkeleton ? <RhythmSkeleton part="totals" /> : null}
                {totals}
                {/* A quiet range has no totals; a line keeps the column from looking broken */}
                {overview && !anyLogged ? (
                  <Text variant="caption" color="inkMuted">
                    Totals and reports for these dates show here once something is logged.
                  </Text>
                ) : null}
              </>
            }
          />
        ) : (
          <>
            {nav}
            {data && syncState === 'offline' ? <OfflineCopyNotice /> : null}
            {showSkeleton ? <RhythmSkeleton /> : null}
            {failed ? <RangeLoadNotice kind="failed" error={query.error} onRetry={retry} withEmpty /> : null}
            {offlineNoCopy ? <RangeLoadNotice kind="offline" onRetry={retry} withEmpty /> : null}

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
                  maxCell={look.maxCell}
                />
              </>
            ) : null}

            {calendar}
            {totals}
          </>
        )}
      </TabScreen>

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
  maxCell: number | null;
  onDayPress: (day: Day) => void;
  onShades: () => void;
  onReport: (report: ReportId) => void;
}

// A mouse has no swipe: the web says scroll
const SIDEWAYS = Platform.OS === 'web' ? 'Scroll sideways' : 'Swipe sideways';

/** RH-Month, RH-Quarter, RH-Year and RH-Filter-prayer, first half: the calendar and its note. */
function OverviewCalendar({ range, filter, states, logged, anyLogged, today, days, maxCell, onDayPress, onShades }: OverviewProps) {
  const scrolls = scrollsSideways(range);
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
        maxCell={maxCell}
      />
      {scrolls ? (
        <Text variant="caption" color="inkMuted">
          {`${SIDEWAYS} to see ${range.preset === 'year' ? 'the whole year' : 'every week'}. It opens on the most recent weeks.`}
        </Text>
      ) : filter === 'all' ? (
        <ShadesLink onPress={onShades} />
      ) : (
        <Text variant="caption" color="inkMuted">
          {filterNote(filter)}
        </Text>
      )}
    </>
  );
}

/** Second half: the range's totals and the reports, once anything is logged in it. */
function OverviewTotals({ range, filter, states, anyLogged, today, joinDay, data, days, unsent, onReport }: OverviewProps) {
  const stats = useMemo(() => overviewStats(data, days, range, filter, today, joinDay), [data, days, range, filter, today, joinDay]);
  // A month or less shows each report's totals (RH-Month); longer ranges their names only (RH-Quarter)
  const rows = useMemo(() => (filter === 'all' ? lookCloser(data, states.length <= 31) : [filterReportRow(filter)]), [data, filter, states.length]);
  if (!anyLogged) return null;
  return (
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
  );
}
