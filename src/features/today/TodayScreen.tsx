import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { prayerTimesKeys } from '@/api/prayer-times';
import { trackingSummaryKeys } from '@/api/tracking-summary';
import { TabScreen } from '@/components/layout/TabScreen';
import { useTabBarInset } from '@/components/layout/tab-bar-inset';
import { useScreenInsets } from '@/components/layout/screen-insets';
import { Enter } from '@/components/motion/Enter';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { DayArc } from '@/components/ui/DayArc';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Loader } from '@/components/ui/Loader';
import { Motif, type MotifVariant } from '@/components/ui/Motif';
import { Notice } from '@/components/ui/Notice';
import { QuickLog } from '@/components/ui/QuickLog';
import { ReturnBanner } from '@/components/ui/ReturnBanner';
import { Text } from '@/components/ui/Text';
import { isApiError } from '@/api/errors';
import { timesProblem, usePrayerTimesConfig, useTodayTimes, type TimesProblem } from '@/features/prayer-times/queries';
import { nowMinutes, toMinutes } from '@/features/prayer-times/time';
import { useAuthStore } from '@/store/auth';
import { makeStyles, typeStyles } from '@/theme';
import { alsoTodayRows, loggedAnything } from './also-today';
import { DayPrayers, usePendingLogs, useLogsState } from './DayPrayers';
import { firstName, greeting, isFriday, localDay, longDay } from './date';
import { hijriLabel } from '@/features/shared/hijri';
import { LoadError, useHeldError } from '@/features/shared/LoadError';
import { MoreSheet } from './MoreSheet';
import { usePrayerLogging } from './PrayerSheets';
import { buildArc, buildDay, nextOpen, type DayPrayer } from './prayers';
import { usePrayerStatuses } from '@/features/shared/prayer-statuses';
import { useDaySummary, useQuietDays } from './queries';
import { useTodayColumns } from './dashboard';
import { LOG_ROUTES, PRAYER_TIMES_HREF, QUICK_TILES, type LogTarget } from './routes';
import { useDelayed } from '@/features/shared/useDelayed';
import { TAP } from '@/utils/pointer';
import { useShortcut } from '@/components/web/shortcuts';

/** The device's clock, ticking each minute so open and upcoming prayers turn over by themselves. */
export function useNow(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

/** The Motif follows the sky: dawn until sunrise, day, dusk from Maghrib, night after Isha. */
export function motifFor(prayers: DayPrayer[], sunrise: string | null | undefined, now: Date): MotifVariant {
  const at = (i: number) => toMinutes(prayers[i]?.at);
  const n = nowMinutes(now);
  const fajr = at(0);
  if (Number.isNaN(fajr)) return 'day';
  if (n < fajr || n >= at(4)) return 'night';
  if (n < (Number.isNaN(toMinutes(sunrise)) ? at(1) : toMinutes(sunrise))) return 'dawn';
  if (n >= at(3)) return 'dusk';
  return 'day';
}

// PROPOSED (Today has no drawn state for these): the Prayer times page's own words, as a Notice
const TIMES_NOTICE: Partial<Record<TimesProblem, { title: string; body: string; action: string }>> = {
  notSet: {
    title: 'Your prayer times aren’t set up yet',
    body: 'Choose whether we calculate them for where you live, or you enter your masjid’s times. It takes a minute.',
    action: 'Set up prayer times',
  },
  noLocation: {
    title: 'Add your city to calculate times',
    body: 'Calculated times depend on where you are. Your city is used for prayer times and nothing else.',
    action: 'Add your city',
  },
  manualIncomplete: {
    title: 'One time to go',
    body: 'Today will show your prayer times once all five are in.',
    action: 'Prayer times',
  },
};

/**
 * TD-Today and its states: Logged (toast), Offline, Sync error (the sync
 * engine's toasts), Prayer details and Not prayed, Add a place, More, Friday,
 * Return, First day and Loading.
 */
export function TodayScreen() {
  const styles = useStyles();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const now = useNow();
  const today = localDay(now);
  const friday = isFriday(today);

  const summary = useDaySummary(today);
  // The day's logs. Logging never waits for them: until they're known (offline on a cold
  // start, a summary that failed, a new day past midnight offline) the circles show what
  // this device has logged and a tap is blind, so it never overwrites a log already there
  const logs = useLogsState(summary);
  const pendingLogs = usePendingLogs(today, logs === 'known');
  const times = useTodayTimes();
  const statuses = usePrayerStatuses();
  const accountStart = user?.createdAt ? localDay(new Date(user.createdAt)) : null;
  const firstDay = accountStart === today;
  const quiet = useQuietDays(today, accountStart);

  // Back from Prayer times or another tab: pick up what changed there
  useFocusEffect(
    useCallback(() => {
      void queryClient.invalidateQueries({ queryKey: prayerTimesKeys.today, refetchType: 'active' });
      void queryClient.invalidateQueries({ queryKey: trackingSummaryKeys.day(today), refetchType: 'active' });
    }, [queryClient, today])
  );

  const timesOk = times.data;
  // Offline with no times saved on the device: they can't load until the connection returns
  const timesUnavailable = !timesOk && !times.error && times.fetchStatus === 'paused';
  // A 400 means "no location" or "manual times incomplete": the mode tells them apart
  const config = usePrayerTimesConfig(!timesOk && isApiError(times.error) && times.error.status === 400);
  const problem = timesOk ? null : timesProblem(times.error, config.data?.calculationMode);
  const prayers = useMemo(
    () =>
      buildDay({
        day: today,
        times: timesOk ?? null,
        logs: summary.data ? (summary.data.dailyPrayers ?? []) : pendingLogs,
        friday,
        now,
        statusNames: statuses.nameOf,
      }),
    [today, timesOk, summary.data, pendingLogs, friday, now, statuses.nameOf]
  );
  const arc = useMemo(() => (timesOk ? buildArc(prayers, now, timesOk.tomorrowFajr) : null), [prayers, now, timesOk]);
  const logging = usePrayerLogging(today, prayers, 'Today', logs === 'known');

  const [moreOpen, setMoreOpen] = useState(false);
  const pending = useRef<LogTarget | null>(null);
  const go = (target: LogTarget) => router.push(LOG_ROUTES[target]);

  // The day couldn't load (failed, or paused offline): the words hold while Try again reads again
  const dayFailed = logs === 'unknown' && (summary.fetchStatus !== 'fetching' || summary.errorUpdateCount > 0);
  const dayError = useHeldError(summary.error, dayFailed);

  // Offline, queries pause rather than load: a paused query isn't "loading", so
  // Today never waits on the network (it opens with what the device has)
  const loadingFirst = logs === 'loading' && !times.data;
  const showLoader = useDelayed(loadingFirst);
  // guide 1, Web: on a wide window the day and its prayers sit beside the rest of the day (dashboard.web.ts)
  const columns = useTodayColumns();
  // The web's L key logs the prayer that's due as prayed, as pressing its circle does, Undo and all (a no-op on phones).
  // Only the current prayer (the latest whose time has come), and only once the times and the day's logs are known:
  // an earlier one left open isn't guessed at, and a second L finds nothing to log
  const current = timesOk ? [...prayers].reverse().find((p) => p.status !== 'upcoming') : undefined;
  const due = logs === 'known' && current?.status === 'open' ? current : null;
  useShortcut('l', () => due && logging.log(due, 'prayed'), !!due);
  if (loadingFirst) return showLoader ? <TodayLoading /> : <View style={styles.blank} />;

  const returning = quiet && logs === 'known' && !loggedAnything(summary.data);
  const offer = returning ? nextOpen(prayers) : null;
  const rows = alsoTodayRows(summary.data);
  const holds = summary.data?.intentions ?? [];
  const name = firstName(user?.displayName);
  const timesNotice = problem ? TIMES_NOTICE[problem] : null;
  let i = 0;

  // Drawn in screen order where they're placed, so the blocks enter one after another as on the phone
  const dayBlock = () =>
    timesNotice ? (
      <Enter index={i++}>
        <Notice icon="clock" title={timesNotice.title} actionLabel={timesNotice.action} onAction={() => router.push(PRAYER_TIMES_HREF)}>
          {timesNotice.body}
        </Notice>
      </Enter>
    ) : (problem && !times.isFetching) || (timesUnavailable && logs !== 'unknown') ? (
      <Enter index={i++}>
        {/* PROPOSED: the 00-start-here error pattern, for times that couldn't load */}
        <LoadError what="prayer times" error={times.error} offline={timesUnavailable} onRetry={() => void times.refetch()} />
      </Enter>
    ) : arc ? (
      <Enter index={i++}>
        <Card overline="Your day">
          <DayArc caption="Next" title={arc.title} now={arc.now} prayers={arc.prayers} />
        </Card>
      </Enter>
    ) : null;
  const salahBlock = () => (
    <Enter index={i++} style={styles.section}>
      <View style={styles.sectionHead}>
        <Text variant="overline" color="inkMuted" accessibilityRole="header">
          Salah today
        </Text>
        {logs !== 'loading' ? (
          <Text variant="caption" color="inkMuted">
            {`${TAP} a circle to log`}
          </Text>
        ) : null}
      </View>
      <DayPrayers state={logs} prayers={prayers} logging={logging} />
    </Enter>
  );
  const alsoBlock = () => (
    <Enter index={i++} style={styles.section}>
      <Text variant="overline" color="inkMuted" accessibilityRole="header">
        Also today
      </Text>
      {rows.length ? (
        <ListGroup>
          {rows.map((r) => (
            <ListRow key={r.id} icon={r.icon} title={r.title} subtitle={r.subtitle} chevron onPress={() => go(r.id)} />
          ))}
        </ListGroup>
      ) : firstDay ? (
        <Text color="inkMuted">Quran, dhikr, a fast, a kindness, a walk. Whatever you’d like to keep track of, it starts here.</Text>
      ) : null}
      <QuickLog
        label="Log something"
        items={QUICK_TILES}
        onSelect={(id) => (id === 'more' ? setMoreOpen(true) : go(id as LogTarget))}
      />
    </Enter>
  );
  const intentionsBlock = () => (
    <Enter index={i++} style={styles.section}>
      <Text variant="overline" color="inkMuted" accessibilityRole="header">
        {holds.length ? 'Holding this week' : 'Your intentions'}
      </Text>
      <View style={styles.chips}>
        {holds.map((h) => (
          <Chip key={h.id} icon="intention" selected={false} onChange={() => go('intention')}>
            {h.intention?.name ?? ''}
          </Chip>
        ))}
        <Chip icon="plus" selected={false} onChange={() => go('intention')}>
          {holds.length ? 'Add' : 'Set an intention'}
        </Chip>
      </View>
    </Enter>
  );

  return (
    <>
      <TabScreen webWidth="content"
        hero={
          <Enter index={i++}>
            <Motif variant={motifFor(prayers, timesOk?.sunrise, now)} height={120} />
          </Enter>
        }
        overline={`${longDay(today)} · ${hijriLabel(today)}`}
        title={name ? `${greeting(now)}, ${name}` : greeting(now)}
      >
        {dayFailed ? (
          // 00-start-here: keep what's on screen, one neutral Notice with Try again
          <LoadError what="today" error={dayError} offline={summary.fetchStatus === 'paused'} onRetry={() => void summary.refetch()} />
        ) : null}

        {returning ? (
          <Enter index={i++}>
            <ReturnBanner
              tone="return"
              title="Welcome back"
              actionLabel={offer ? `Log ${offer.label}` : undefined}
              onAction={offer ? () => logging.log(offer, 'prayed') : undefined}
            >
              There is nothing to catch up on. Begin wherever you are.
            </ReturnBanner>
          </Enter>
        ) : friday ? (
          <Enter index={i++}>
            <ReturnBanner tone="sacred" icon="moon" title="It’s Jumu’ah">
              Surah Al-Kahf, salawat on the Prophet ﷺ, and an early start for the masjid, if you’d like.
            </ReturnBanner>
          </Enter>
        ) : null}

        {columns ? (
          <View style={styles.grid} testID="today-columns">
            <View style={[styles.primary, !returning && styles.primaryBeside]}>
              {dayBlock()}
              {salahBlock()}
            </View>
            {/* guide 1: the intentions sit at the top of the wider column, then the rest of the day */}
            {returning ? null : (
              <View style={styles.secondary} testID="today-secondary">
                {intentionsBlock()}
                {alsoBlock()}
              </View>
            )}
          </View>
        ) : (
          <>
            {dayBlock()}
            {salahBlock()}
            {returning ? null : (
              <>
                {alsoBlock()}
                {intentionsBlock()}
              </>
            )}
          </>
        )}
      </TabScreen>

      {logging.sheets}
      <MoreSheet
        visible={moreOpen}
        onClose={() => setMoreOpen(false)}
        onChoose={(target) => {
          pending.current = target;
          setMoreOpen(false);
        }}
        onClosed={() => {
          const target = pending.current;
          pending.current = null;
          if (target) go(target);
        }}
      />
    </>
  );
}

/** TD-Loading: the arch Loader with one calm line, only after 400 ms. */
export function TodayLoading() {
  const styles = useStyles();
  const insets = useScreenInsets();
  const tabBar = useTabBarInset();
  return (
    <View style={[styles.loading, { paddingTop: insets.top, paddingBottom: tabBar.bottom }]}>
      <Loader label="Preparing today" />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  blank: { flex: 1, backgroundColor: t.colors.canvas },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.canvas },
  section: { gap: t.space[3] },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: t.space[3] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  // 5 and 7 of 12 columns with a space-8 gutter; each column stacks its blocks space-8 apart, as the page does
  grid: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space[8] },
  // The day's card holds its overline inside, the other column's first block starts with one: the
  // card starts an overline line and its gap lower, so both columns' cards line up
  primary: { flexGrow: 5, flexShrink: 1, flexBasis: 0, minWidth: 0, gap: t.space[8] },
  primaryBeside: { paddingTop: typeStyles.overline.lineHeight + t.space[3] },
  secondary: { flexGrow: 7, flexShrink: 1, flexBasis: 0, minWidth: 0, gap: t.space[8] },
}));
