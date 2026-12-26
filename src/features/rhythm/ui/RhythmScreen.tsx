import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { TabScreen } from '@/components/layout/TabScreen';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { AheadCard } from '@/features/ahead/ui/AheadCard';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Text } from '@/components/ui/Text';
import { LinkButton } from '@/components/ui/TextLink';
import type { InsightArea } from '@/api/rhythm';
import { useServerIds } from '@/features/growth/shared/useServerIds';
import { OwnRhythm } from '@/features/own/ui/OwnRhythm';
import { useGoals, useRoutine } from '@/features/routine/queries';
import { START_HREF } from '@/features/routine/routes';
import { useGoalSheets } from '@/features/routine/ui/useGoalSheets';
import { useRoutineSheets } from '@/features/routine/ui/useRoutineSheets';
import { shortDay } from '@/features/routine/words';
import { useDelayed } from '@/features/shared/useDelayed';
import { LOG_ROUTES, type LogTarget } from '@/features/today/routes';
import { useAuthStore } from '@/store/auth';
import { checkConnection, useSyncStatus } from '@/sync';
import { makeStyles } from '@/theme';
import type { ReportId } from '../areas';
import { monthName, monthStart, monthTitle, yearOf, type Day } from '../dates';
import { useRhythmLayout } from '../layout';
import { nextSteps, type NextStep } from '../next';
import { headline, kpis, partRows, passedDays, trend, weekdays, weekdayWords } from '../numbers';
import { pendingCount, withPending, withPendingRoutine } from '../pending';
import { rhythmInView, rhythmShows } from '../ahead';
import { useFirstDay, useIsMissed, useQueuedWrites, useRangeInsights, useRhythmFreshness, useRhythmToday, useUnseenWrites } from '../queries';
import { canGoEarlier, canGoLater, DAYS_IN_GRID, PERIODS, presetOptions, presetRange, rangeBefore, resolveRange, type CustomRange, type Period, type Range, type RangeChoice } from '../ranges';
import { areaReportRow } from '../reports';
import { dayMap } from '../shades';
import { EVERYTHING, onlyArea, partsOf, reachedIn, statesOf, wholeOf, type Show, type ShowContext } from '../show';
import { Columns } from './Columns';
import { CustomRangeSheet } from './CustomRangeSheet';
import { Kpis } from './Kpis';
import { MiniMonths } from './MiniMonths';
import { MonthGrid } from './MonthGrid';
import { OfflineCopyNotice, RangeLine, RangeLoadNotice, RangeNav, RhythmColumns, RhythmSkeleton } from './parts';
import { PartRows } from './PartRows';
import { ShadesSheet } from './ShadesSheet';
import { ShowBar, ShowSheet } from './ShowBar';
import { WeekGrid } from './WeekGrid';
import { wins } from '../wins';

/** Where "Look closer" goes: the report for the same range (/rhythm/prayer?…). */
export function reportHref(report: ReportId, range: Pick<Range, 'period' | 'start' | 'through'>): Href {
  return `/rhythm/${report}?period=${range.period}&from=${range.start}&to=${range.through}` as const;
}

/** A day opens on a page of its own; today's is Today. */
export const dayHref = (day: Day, today: Day): Href => (day === today ? '/today' : (`/rhythm/day/${day}` as Href));

/** "in November", "last week", "in 2025": how the range before is named beside a number. */
export function beforeWordsOf(range: Range, before: Range, offset: number): string {
  switch (range.period) {
    case 'week':
      return offset === 0 ? 'last week' : 'the week before';
    case 'month':
      return `in ${yearOf(before.start) === yearOf(range.start) ? monthName(before.start) : monthTitle(before.start)}`;
    case 'year':
      return `in ${yearOf(before.start)}`;
    default:
      return 'in the days before';
  }
}

const LOG_FOR: Record<Exclude<InsightArea, 'prayer'>, LogTarget> = { quran: 'quran', dhikr: 'dhikr', fasting: 'fasting', charity: 'charity', study: 'study', skills: 'skill', health: 'fitness', tasks: 'task' };

const TREND_TITLE = { day: 'Day by day', week: 'Week by week', month: 'Month by month' } as const;

/**
 * The Rhythm tab: a week, a month, a year or any dates, of everything, the
 * routine, a goal or any mix, as one page: a sentence and a calendar, the key
 * numbers beside the range before, what to do next, how it went over time and
 * by day of the week, each thing one by one, and what was reached.
 *
 * Built from one call for each range (GET /tracking/summary/insights), kept
 * on the device for opening offline, with this device's unsent logs laid over
 * the calendar. Every number is measured against what the person chose.
 */
export function RhythmScreen() {
  const styles = useStyles();
  const today = useRhythmToday();
  const firstDay = useFirstDay();
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const isMissed = useIsMissed();
  const syncState = useSyncStatus((s) => s.state);
  const look = useRhythmLayout();
  const resolve = useServerIds();

  const [choice, setChoice] = useState<RangeChoice>({ period: 'month', offset: 0, custom: null });
  const [show, setShow] = useState<Show>(EVERYTHING);
  const [sheet, setSheet] = useState<'custom' | 'shades' | 'show' | null>(null);

  // ── What it's made of ──────────────────────────────────────────────────────

  const range = useMemo(() => resolveRange(choice, today), [choice, today]);
  // What was logged meanwhile is counted before they come back to this range
  useEffect(() => rhythmShows(choice), [choice]);
  useFocusEffect(
    useCallback(() => {
      rhythmInView(true);
      return () => rhythmInView(false);
    }, [])
  );
  const query = useRangeInsights(range.start, range.through);
  useRhythmFreshness(range.start, range.through, firstDay);
  const unseen = useUnseenWrites(range.start, range.through);
  const queued = useQueuedWrites();
  const routineItems = useRoutine().data;
  const routineKnown = routineItems !== undefined;
  const goalList = useGoals().data;
  const items = useMemo(() => (routineItems ?? []).map((i) => ({ ...i, id: resolve(i.id) })), [routineItems, resolve]);
  const goals = useMemo(() => (goalList ?? []).map((g) => ({ ...g, id: resolve(g.id), itemId: g.itemId && resolve(g.itemId), ...(g.itemIds ? { itemIds: g.itemIds.map(resolve) } : null) })), [goalList, resolve]);

  const earlier = useMemo(() => rangeBefore(choice, range, today), [choice, range, today]);
  // Only beside a range they were here for all of: three days of November say nothing about December
  const hasBefore = firstDay !== null && earlier.start >= firstDay;
  const beforeQuery = useRangeInsights(earlier.start, earlier.through, hasBefore);
  const before = hasBefore ? beforeQuery.data : undefined;
  const beforeWords = beforeWordsOf(range, earlier, choice.offset);

  // The answer with this device's own unsent logs on it; the answer itself when there are none
  const data = useMemo(() => (query.data ? withPendingRoutine(query.data, unseen, items, userId, resolve, today) : undefined), [query.data, unseen, items, userId, resolve, today]);
  const days = useMemo(() => dayMap(withPending(data?.days ?? [], unseen, range.start, range.through, isMissed, userId)), [data, unseen, range.start, range.through, isMissed, userId]);
  const unsent = useMemo(() => pendingCount(queued, range.start, range.through, isMissed, userId), [queued, range.start, range.through, isMissed, userId]);

  const ctx = useMemo<ShowContext | null>(() => (data ? { data, days, items, goals, today } : null), [data, days, items, goals, today]);
  const beforeCtx = useMemo<ShowContext | null>(() => (before ? { data: before, days: dayMap(before.days), items, goals, today } : null), [before, items, goals, today]);
  const passed = useMemo(() => passedDays(range, firstDay), [range, firstDay]);

  // ── States ─────────────────────────────────────────────────────────────────

  const firstLoad = !data && query.isPending && query.fetchStatus === 'fetching';
  const showSkeleton = useDelayed(firstLoad);
  const offlineNoCopy = !data && query.fetchStatus === 'paused';
  const failed = !data && query.isError;
  const anyLogged = days.size > 0;
  // Only an account whose first day is known and in view is new; a quiet range of an older account keeps its calendar
  const newAccount = !!data && !anyLogged && !data.own?.length && firstDay !== null && !canGoEarlier(range, firstDay, today) && range.period !== 'custom';

  const choosePeriod = useCallback((period: Period) => {
    // Dates opens the sheet; the range on screen stays until dates are chosen
    if (period === 'custom') setSheet('custom');
    else setChoice((c) => ({ period, offset: 0, custom: c.custom }));
  }, []);
  const step = (by: number) => setChoice((c) => ({ ...c, offset: Math.min(0, c.offset + by) }));
  const openMonth = useCallback(
    (month: Day) => {
      const months = (yearOf(month) - yearOf(today)) * 12 + (Number(month.slice(5, 7)) - Number(monthStart(today).slice(5, 7)));
      setChoice((c) => ({ period: 'month', offset: Math.min(0, months), custom: c.custom }));
    },
    [today]
  );
  const openDay = useCallback((day: Day) => router.push(dayHref(day, today)), [today]);
  const retry = () => {
    void checkConnection();
    void query.refetch();
  };
  // (in the first month, "since you began" is the only stretch there is)
  const customInitial: CustomRange = choice.custom ?? presetRange(presetOptions(today, firstDay).some((o) => o.value === 'm3') ? 'm3' : 'd30', today, firstDay);

  // The routine's and the goals' own sheets, so what to do next is done from here
  const routine = useRoutineSheets(today, undefined, { onlyWhenOpen: true });
  const goalSheets = useGoalSheets({ onAddToRoutine: () => routine.add() });

  function doNext(next: NextStep) {
    switch (next.kind) {
      case 'start':
        return router.push(START_HREF);
      case 'prayer':
        return router.push(reportHref('prayer', range));
      case 'quiet':
        // The five prayers are logged on Today
        return next.area === 'prayer' ? router.navigate('/today') : router.push(LOG_ROUTES[LOG_FOR[next.area]]);
      case 'goal': {
        const goal = goalSheets.goals.find((g) => resolve(g.id) === next.goalId);
        return goal ? goalSheets.open(goal) : undefined;
      }
      default: {
        const item = routine.items.find((i) => resolve(i.id) === next.itemId);
        return item ? routine.edit(item) : undefined;
      }
    }
  }

  // ── The page ───────────────────────────────────────────────────────────────

  const nav =
    range.period === 'custom' ? (
      <RangeLine words={range.heading} onChange={() => setSheet('custom')} />
    ) : (
      <RangeNav heading={range.heading} canEarlier={canGoEarlier(range, firstDay, today)} canLater={canGoLater(choice)} onEarlier={() => step(-1)} onLater={() => step(1)} />
    );
  const switcher = <SegmentedControl block label="Period" options={PERIODS} value={sheet === 'custom' ? 'custom' : choice.period} onChange={choosePeriod} />;

  // Worked out once for these days and this choice: opening a sheet doesn't draw and name every square again
  const view = useMemo(() => {
    if (!ctx) return null;
    const whole = wholeOf(show, ctx);
    const parts = partsOf(show, ctx);
    const chart = trend(show, ctx, range, firstDay);
    const current = range.through === today && (show.kind === 'all' || show.kind === 'routine');
    const area = onlyArea(show);
    return {
      whole,
      weekRows: parts.length > 1 ? [{ ...whole, label: 'All' }, ...parts] : parts,
      states: statesOf(whole, range.start, range.end, today, firstDay),
      headline: anyLogged || show.kind !== 'all' ? headline(show, ctx, passed) : ctx.data.own?.length ? 'Only your own lists were logged on these dates.' : 'Nothing logged on these dates.',
      chart,
      lived: chart.columns.filter((x) => x.height !== null),
      byWeekday: weekdays(show, ctx, passed),
      rows: partRows(show, ctx, passed),
      reached: reachedIn(ctx.goals, range, show.kind === 'goal' ? show.id : null),
      report: area ? areaReportRow(area) : null,
      // Only once the routine is known: without it everyone would look as if they had none
      next: current && routineKnown ? nextSteps({ data: ctx.data, days: [...ctx.days.values()], before, beforeWords, items: ctx.items, goals: ctx.goals, today, firstDay, passed: passed.length }) : [],
      well: show.kind === 'all' || show.kind === 'routine' ? wins(ctx, passed, firstDay) : [],
      numbers: kpis(show, ctx, range, firstDay),
      numbersBefore: beforeCtx ? { items: kpis(show, beforeCtx, earlier, firstDay), words: beforeWords } : null,
    };
  }, [ctx, show, range, firstDay, today, anyLogged, passed, before, beforeWords, beforeCtx, earlier, routineKnown]);

  const blocks = view && !newAccount ? pageBlocks(view) : null;

  function pageBlocks({ whole, weekRows, states, headline: sentence, chart, lived, byWeekday, rows, reached, report, next, well, numbers, numbersBefore }: NonNullable<typeof view>): {
    calendar: ReactNode;
    trend: ReactNode;
    numbers: ReactNode;
    rest: ReactNode;
  } {
    return {
      calendar: (
        <Card style={styles.card}>
          <Text variant="headline">{sentence}</Text>
          {range.period === 'week' ? (
            <WeekGrid states={states} rows={weekRows} today={today} words={range.heading} onDayPress={openDay} />
          ) : states.length <= DAYS_IN_GRID ? (
            <MonthGrid states={states} thing={whole} today={today} onDayPress={openDay} />
          ) : (
            <MiniMonths states={states} across={look.months} onMonthPress={openMonth} />
          )}
          <View style={styles.foot}>
            <Text variant="caption" color="inkMuted" style={styles.footWords}>
              {states.length > DAYS_IN_GRID ? 'Press a month to open it' : 'Press a day to open it'}
            </Text>
            <LinkButton variant="caption" onPress={() => setSheet('shades')}>How the shades work</LinkButton>
          </View>
          {unsent > 0 ? (
            <Text variant="caption" color="inkMuted">
              Entries still on this device show on the calendar now. The other numbers add them once they’re sent.
            </Text>
          ) : null}
        </Card>
      ),
      trend:
        lived.length > 1 && lived.some((x) => x.height! > 0) ? (
          <Section title={TREND_TITLE[chart.by]}>
            <Card style={styles.card}>
              <Columns
                key={`${range.start}-${range.end}`}
                items={chart.columns}
                start={chart.columns.lastIndexOf(lived[lived.length - 1]!)}
                action={
                  chart.by === 'month'
                    ? (item) => (
                        <Button variant="quiet" size="sm" onPress={() => openMonth(item.key)} accessibilityLabel={`Open ${item.title}`}>
                          Open
                        </Button>
                      )
                    : undefined
                }
              />
            </Card>
          </Section>
        ) : null,
      numbers: (
        <>
          {well.length ? (
            <ListGroup title="Going well">
              {well.map((w) => (
                <ListRow key={w.key} icon={w.icon} title={w.title} subtitle={w.words} />
              ))}
            </ListGroup>
          ) : null}
          {next.length ? (
            <ListGroup title="One thing to try">
              {next.map((n) => (
                <ListRow key={n.key} icon={n.icon} title={n.title} subtitle={n.words} chevron onPress={() => doNext(n)} />
              ))}
            </ListGroup>
          ) : null}
          <Section title="In numbers">
            <Kpis items={numbers} before={numbersBefore} />
          </Section>
        </>
      ),
      rest: (
        <>
          {byWeekday ? (
            <Section title="Days of the week">
              <Card style={styles.card}>
                <Text variant="label">{weekdayWords(byWeekday)}</Text>
                <Columns
                  key={`w-${range.start}-${range.end}`}
                  items={byWeekday.map((d) => ({ key: d.name, label: d.name.slice(0, 3), title: `${d.name}s`, words: d.words.replace(/^./, (x) => x.toUpperCase()), height: d.share }))}
                  start={byWeekday.reduce((best, d, i) => (d.share > byWeekday[best]!.share ? i : best), 0)}
                />
              </Card>
            </Section>
          ) : null}
          {rows.length ? (
            <Section title={show.kind === 'all' ? 'Area by area' : 'One by one'}>
              <PartRows rows={rows} onShow={setShow} />
            </Section>
          ) : null}
          {show.kind === 'all' && data?.own?.length ? <OwnRhythm lists={data.own} from={firstDay && firstDay > range.start ? firstDay : range.start} to={range.through} today={today} /> : null}
          {reached.length ? (
            <ListGroup title="Reached">
              {reached.map((r) => (
                <ListRow
                  key={r.key}
                  icon="check"
                  title={r.whole ? r.title : r.what}
                  subtitle={r.whole ? 'Goal reached' : r.title}
                  value={shortDay(r.day, today)}
                  onPress={() => {
                    const goal = goalSheets.goals.find((g) => resolve(g.id) === r.goalId);
                    if (goal) goalSheets.open(goal);
                  }}
                />
              ))}
            </ListGroup>
          ) : null}
          {report && anyLogged ? (
            <ListGroup title="Look closer">
              <ListRow icon={report.icon} title={report.title} subtitle={report.subtitle} chevron onPress={() => router.push(reportHref(report.report, range))} />
            </ListGroup>
          ) : null}
        </>
      ),
    };
  }

  return (
    <>
      <TabScreen webWidth="content" title="Rhythm" titleMinHeight gap={6} switcher={look.switcher ? <View style={look.switcher}>{switcher}</View> : switcher}>
        <AheadCard />
        {newAccount ? null : <ShowBar show={show} onShow={setShow} onChoose={() => setSheet('show')} items={items} goals={goals} />}
        {nav}
        {data && syncState === 'offline' ? <OfflineCopyNotice /> : null}
        {showSkeleton ? <RhythmSkeleton /> : null}
        {failed ? <RangeLoadNotice kind="failed" error={query.error} onRetry={retry} withEmpty /> : null}
        {offlineNoCopy ? <RangeLoadNotice kind="offline" onRetry={retry} withEmpty /> : null}
        {newAccount ? (
          <>
            <EmptyState icon="rhythm" title={firstDay === today ? 'This is day one' : 'Today can be day one'}>
              Nothing before it is counted here. Log a prayer or anything else on Today, and this page grows with you.
            </EmptyState>
            <Button variant="primary" size="lg" block onPress={() => router.navigate('/today')}>
              Go to Today
            </Button>
          </>
        ) : null}
        {blocks && look.columns ? (
          <RhythmColumns
            left={
              <>
                {blocks.calendar}
                {blocks.trend}
              </>
            }
            right={
              <>
                {blocks.numbers}
                {blocks.rest}
              </>
            }
          />
        ) : blocks ? (
          <>
            {blocks.calendar}
            {blocks.numbers}
            {blocks.trend}
            {blocks.rest}
          </>
        ) : null}
      </TabScreen>

      <ShadesSheet visible={sheet === 'shades'} onClose={() => setSheet(null)} />
      <ShowSheet
        visible={sheet === 'show'}
        show={show}
        items={items}
        goals={goals}
        onShow={(s) => {
          setShow(s);
          setSheet(null);
        }}
        onClose={() => setSheet(null)}
      />
      <CustomRangeSheet
        visible={sheet === 'custom'}
        initial={customInitial}
        today={today}
        firstDay={firstDay}
        onApply={(custom) => {
          setChoice({ period: 'custom', offset: 0, custom });
          setSheet(null);
        }}
        onClose={() => setSheet(null)}
      />
      {routine.sheets}
      {goalSheets.sheets}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <SectionTitle>{title}</SectionTitle>
      {children}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[2] },
  card: { padding: t.space[4], gap: t.space[4] },
  foot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: t.space[3], paddingTop: t.space[3], borderTopWidth: 1, borderTopColor: t.colors.line },
  footWords: { flexShrink: 1 },
}));
