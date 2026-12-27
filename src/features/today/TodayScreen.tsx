import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { prayerTimesKeys } from '@/api/prayer-times';
import { trackingSummaryKeys } from '@/api/tracking-summary';
import { TabScreen } from '@/components/layout/TabScreen';
import { useTabBarInset } from '@/components/layout/tab-bar-inset';
import { useScreenInsets } from '@/components/layout/screen-insets';
import { Enter } from '@/components/motion/Enter';
import { DayArc } from '@/components/ui/DayArc';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Loader } from '@/components/ui/Loader';
import { Notice } from '@/components/ui/Notice';
import { QuickLog } from '@/components/ui/QuickLog';
import { ReturnBanner } from '@/components/ui/ReturnBanner';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Text } from '@/components/ui/Text';
import { isApiError } from '@/api/errors';
import { timesProblem, usePrayerTimesConfig, useTodayTimes, type TimesProblem } from '@/features/prayer-times/queries';
import { comingSoon, dayCaption, holdSpanLabel, stillToDo } from '@/features/growth/intentions/logic';
import { useHoldsOn, useTasksAhead, useTasksOn, useTasksRecent, useTaskStatuses } from '@/features/growth/intentions/queries';
import { TaskList } from '@/features/growth/intentions/ui/TaskList';
import { usePlan } from '@/features/growth/intentions/ui/usePlan';
import { routineKeys } from '@/api/routine';
import { useFirstDay } from '@/features/rhythm/queries';
import { changeExcused } from '@/features/routine/mutations';
import { EXCUSED_HREF } from '@/features/routine/routes';
import { aboutToday, askStill, excusedOn } from '@/features/routine/versions';
import { shortDay } from '@/features/routine/words';
import { useOfflineMutation } from '@/sync';
import { goalsForToday } from '@/features/routine/logic';
import { GoalsToday } from '@/features/routine/ui/GoalsToday';
import { AheadLine } from '@/features/ahead/ui/AheadCard';
import { QiblaButton } from '@/features/qibla/ui/QiblaButton';
import { readHref } from '@/features/quran/routes';
import { useQuranKept } from '@/features/worship/queries';
import { spanWords } from '@/features/worship/quran';
import { surah as surahOf } from '@/ledger/catalogue';
import { RoutineList } from '@/features/routine/ui/RoutineList';
import { StartSmallCard } from '@/features/routine/ui/StartSmallCard';
import { useGoalSheets } from '@/features/routine/ui/useGoalSheets';
import { useRoutineSheets } from '@/features/routine/ui/useRoutineSheets';
import { useDayForRoutine } from '@/features/routine/useDayForRoutine';
import { KeyNeedNotice, useKeyNeed } from '@/features/key/KeyNeed';
import { ElsewhereNotice, useElsewhere } from '@/features/reminders/ui/ElsewhereNotice';
import { ReminderOffer, useReminderOffer, useRemindersRead } from '@/features/reminders/ui/ReminderOffer';
import { useAuthStore } from '@/store/auth';
import { makeStyles } from '@/theme';
import { alsoTodayRows, loggedAnything } from './also-today';
import { DayPrayers, usePendingLogs, useLogsState } from './DayPrayers';
import { dayOf, firstName, greeting, isFriday, localDay, longDay, parseDay } from './date';
import { hijriLabel } from '@/features/shared/hijri';
import { LoadError, useHeldError } from '@/features/shared/LoadError';
import { MoreSheet } from './MoreSheet';
import { usePrayerLogging } from './PrayerSheets';
import { buildArc, buildDay, fridayPrayer, nextOpen, rowWords } from './prayers';
import { usePrayerStatuses } from '@/features/shared/prayer-statuses';
import { useDaySummary, useQuietDays } from './queries';
import { useTodayColumns } from './dashboard';
import { useLastNight } from './useLastNight';
import { useNow } from './useNow';
import { useSteady } from './useSteady';
import { LOG_ROUTES, PRAYER_TIMES_HREF, SEE_ROUTES, QUICK_TILES, type LogTarget } from './routes';
import { useDelayed } from '@/features/shared/useDelayed';
import { useShortcut } from '@/components/web/shortcuts';

// PROPOSED (Today has no drawn state for these): the Prayer times page's own words, as a Notice
const TIMES_NOTICE: Partial<Record<TimesProblem, { title: string; body: string; action: string }>> = {
  notSet: {
    title: 'Your prayer times aren’t set up yet',
    body: 'Choose whether we calculate them for where you live, or you enter your masjid’s times. It takes a minute.',
    action: 'Set up prayer times',
  },
  noLocation: {
    title: 'Add your city to calculate times',
    body: 'Calculated times depend on where you are. Your city is used for prayer times and the Qibla, and nothing else.',
    action: 'Add your city',
  },
  manualIncomplete: {
    title: 'One time to go',
    body: 'Today will show your prayer times once all five are in.',
    action: 'Prayer times',
  },
};

/**
 * Today. The day in one card (the arc, then the five prayers to tick off),
 * the person's routine, what there is to do today and in the next few days,
 * their goals, the intentions being held, and the rest of what can be logged.
 * Everything planned is done in place: ticking, counting, adding a task and
 * holding an intention never leave the page.
 *
 * Its states: Logged (toast), Offline, Sync error (the sync engine's toasts),
 * Prayer details and Not prayed, Add a place, More, Friday, Return, First day
 * and Loading.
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
  // Kept on the device from here, so every "which day" knows how far back it goes
  useFirstDay();

  // Back from Prayer times or another tab: pick up what changed there
  useFocusEffect(
    useCallback(() => {
      void queryClient.invalidateQueries({ queryKey: prayerTimesKeys.today, refetchType: 'active' });
      void queryClient.invalidateQueries({ queryKey: trackingSummaryKeys.day(today), refetchType: 'active' });
      // A log made elsewhere can move a goal on
      void queryClient.invalidateQueries({ queryKey: routineKeys.goals, refetchType: 'active' });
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
        friday: friday ? fridayPrayer(user?.sex) : null,
        now,
        statusNames: statuses.nameOf,
      }),
    [today, timesOk, summary.data, pendingLogs, friday, user?.sex, now, statuses.nameOf]
  );
  const logging = usePrayerLogging(today, prayers, 'Today', logs === 'known');

  const offerReminders = useReminderOffer();
  const remindersRead = useRemindersRead();
  const elsewhere = useElsewhere();
  const keyNeeds = useKeyNeed('today') !== null;
  const [moreOpen, setMoreOpen] = useState(false);
  const pending = useRef<LogTarget | null>(null);
  const tasks = useTasksOn(today);
  const holds = useHoldsOn(today).data ?? [];
  const plan = usePlan();
  const statusRefs = useTaskStatuses().data;
  const recent = useTasksRecent().data;
  const ahead = useTasksAhead().data;
  const soon = useMemo(() => comingSoon(ahead, parseDay(today)), [ahead, today]);
  // Left undone in the last few days first, then today's, in one list: ticking one never moves it
  const carried = useMemo(() => stillToDo(recent, statusRefs), [recent, statusRefs]);
  const routineDay = useDayForRoutine(today, summary.data);
  const routine = useRoutineSheets(today, summary.data);
  const kept = useQuranKept();
  const goals = useGoalSheets({ onAddToRoutine: () => routine.add() });
  const changeExcusedM = useOfflineMutation(changeExcused);
  const night = useLastNight(today, now, timesOk, accountStart, routine.calendar);
  const arc = useMemo(
    () => (timesOk ? buildArc({ prayers, now, tomorrowFajr: timesOk.tomorrowFajr, sunrise: timesOk.sunrise, yesterday: night.prayers, excused: !!excusedOn(routine.calendar, today) }) : null),
    [prayers, now, timesOk, night.prayers, routine.calendar, today]
  );
  const go = (target: LogTarget) => {
    // Planned right here; the others open their own log sheet
    if (target === 'task') plan.addTask();
    else if (target === 'intention') plan.startHold();
    else router.push(LOG_ROUTES[target]);
  };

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
  const waiting = night.row?.prayer.status === 'open' ? night.row : null;
  useShortcut('l', () => (waiting ? waiting.onMark() : due && logging.log(due, 'prayed')), !!(waiting ?? due));
  // Nobody comes back from days nothing was asked on
  const back = quiet && logs === 'known' && !loggedAnything(summary.data) && !excusedOn(routine.calendar, today);
  const above = useSteady(back ? 'welcome' : offerReminders && timesOk && !firstDay ? 'reminders' : null, logs === 'known' && !!timesOk && remindersRead && quiet !== null && routine.known, today);
  if (loadingFirst) return showLoader ? <TodayLoading /> : <View style={styles.blank} />;

  const returning = above === 'welcome';
  const offer = returning ? nextOpen(prayers) : null;
  const rows = alsoTodayRows(summary.data);
  const name = firstName(user?.displayName);
  const timesNotice = problem ? TIMES_NOTICE[problem] : null;
  let i = 0;

  // Drawn in screen order where they're placed, so the blocks enter one after another as on the phone
  const timesBlock = () =>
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
    ) : null;
  const dayBlock = () => (
    <Enter index={i++} style={styles.section}>
      <SectionTitle action={<QiblaButton />}>Salah today</SectionTitle>
      <DayPrayers
        state={logs}
        prayers={prayers}
        words={rowWords(prayers, now, timesOk?.sunrise)}
        logging={logging}
        before={night.row}
        header={
          arc ? (
            <View style={styles.arc}>
              <DayArc {...arc} />
            </View>
          ) : null
        }
      />
    </Enter>
  );
  const tasksBlock = () => (
    <Enter index={i++}>
      <View style={styles.blocks}>
        <TaskList
          title="Tasks"
          tasks={[...carried, ...(tasks.data ?? [])]}
          plan={plan}
          caption={(t) => dayCaption(dayOf(t.date), now)}
          onOpen={(t) => (dayOf(t.date) < today ? plan.openCarried(t) : plan.openTask(t))}
          countsToday
          onAdd={() => plan.addTask()}
        />
        {soon.length ? <TaskList title="Coming up" tasks={soon} plan={plan} caption={(t) => dayCaption(dayOf(t.date), now)} countsToday inOrder /> : null}
      </View>
    </Enter>
  );
  const place = kept.data?.places[0];
  const reading = place ? { words: `Carry on from ${spanWords(surahOf(place.surah)!.name, place.verse, place.verse)}`, onPress: () => router.push(readHref(place)) } : null;
  // Nothing to say until the device knows whether there is a routine
  const hasRoutine = routine.items.some((r) => !r.archivedAt);
  const about = aboutToday(routine.calendar, today);
  const excused = excusedOn(routine.calendar, today);
  const still = askStill(excused, today) ? excused : null;
  const routineBlock = () =>
    !routine.known ? null : (
      <Enter index={i++}>
        {still ? (
          <Notice
            icon="sleep"
            title={`Your excused days have been on since ${shortDay(still.startDate, today)}`}
            actionLabel="Keep them on"
            onAction={() => changeExcusedM.mutate({ id: still.id, wanted: true }, { toast: null })}
            secondaryLabel="Choose their last day"
            onSecondary={() => router.push(EXCUSED_HREF)}
          >
            Are they still what you need? Either answer is fine.
          </Notice>
        ) : null}
        {hasRoutine ? <RoutineList day={today} summary={routineDay} sheets={routine} about={about && { ...about, onPress: () => router.push(about.href) }} canAdd reading={reading} /> : <StartSmallCard />}
        <AheadLine />
      </Enter>
    );
  const goalsBlock = () =>
    goalsForToday(goals.goals, today).length ? (
      <Enter index={i++}>
        <GoalsToday sheets={goals} today={today} />
      </Enter>
    ) : null;
  // The tiles come before what's logged: under it they moved further down with every log, two screens away on a full day
  const alsoBlock = () => (
    <Enter index={i++}>
      <View style={styles.blocks}>
        <View style={styles.section}>
          <SectionTitle>Log something</SectionTitle>
          {!rows.length && firstDay ? (
            <Text color="inkMuted" style={styles.words}>
              Quran, dhikr, a fast, a kindness, a walk. Whatever you’d like to keep track of, it starts here.
            </Text>
          ) : null}
          <QuickLog label="Log something" items={QUICK_TILES} onSelect={(id) => (id === 'more' ? setMoreOpen(true) : go(id as LogTarget))} />
        </View>
        {rows.length ? (
          <View style={styles.section}>
            <SectionTitle>Also today</SectionTitle>
            <ListGroup>
              {rows.map((r) => (
                <ListRow key={r.id} icon={r.icon} title={r.title} subtitle={r.subtitle} chevron onPress={() => router.push(SEE_ROUTES[r.id])} />
              ))}
            </ListGroup>
          </View>
        ) : null}
      </View>
    </Enter>
  );
  const intentionsBlock = () => (
    <Enter index={i++}>
      <ListGroup title="Intentions">
        {[
          ...holds.map((h) => <ListRow key={h.id} icon="intention" title={h.intention?.name ?? ''} subtitle={holdSpanLabel(h)} onPress={() => plan.openHold(h)} />),
          <ListRow key="add" icon="plus" title="Hold an intention" tone="action" onPress={() => plan.startHold()} />,
        ]}
      </ListGroup>
    </Enter>
  );

  return (
    <>
      <TabScreen
        webWidth="content"
        gap={6}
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
              {user?.sex === 'FEMALE'
                ? 'Surah Al-Kahf and salawat on the Prophet ﷺ, if you’d like.'
                : 'Surah Al-Kahf, salawat on the Prophet ﷺ, and an early start for the masjid, if you’d like.'}
            </ReturnBanner>
          </Enter>
        ) : null}

        {keyNeeds && !returning ? (
          <Enter index={i++}>
            <KeyNeedNotice />
          </Enter>
        ) : null}
        {timesBlock()}
        {elsewhere ? (
          <Enter index={i++}>
            <ElsewhereNotice />
          </Enter>
        ) : null}
        {above === 'reminders' && offerReminders ? (
          <Enter index={i++}>
            <ReminderOffer />
          </Enter>
        ) : null}
        {columns ? (
          <View style={styles.grid} testID="today-columns">
            <View style={styles.column}>
              {dayBlock()}
              {goalsBlock()}
              {intentionsBlock()}
            </View>
            <View style={styles.column} testID="today-secondary">
              {routineBlock()}
              {tasksBlock()}
              {alsoBlock()}
            </View>
          </View>
        ) : (
          <>
            {dayBlock()}
            {routineBlock()}
            {tasksBlock()}
            {goalsBlock()}
            {intentionsBlock()}
            {alsoBlock()}
          </>
        )}
      </TabScreen>

      {logging.sheets}
      {night.sheets}
      {plan.sheets}
      {routine.sheets}
      {goals.sheets}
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
  section: { gap: t.space[2] },
  blocks: { gap: t.space[6] },
  arc: { paddingTop: t.space[4], paddingBottom: t.space[3], paddingHorizontal: t.space[4] },
  words: { paddingHorizontal: t.space[1], paddingBottom: t.space[1] },
  // Two equal columns, each stacking its sections as the page does; both start with a heading, so their cards line up
  grid: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space[8] },
  column: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, gap: t.space[6] },
}));
