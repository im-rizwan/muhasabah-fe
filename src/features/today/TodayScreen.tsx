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
import { DaySlide } from '@/components/ui/DaySlide';
import { Loader } from '@/components/ui/Loader';
import { Notice } from '@/components/ui/Notice';
import { NoteStrip } from '@/components/ui/NoteStrip';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { LinkButton } from '@/components/ui/TextLink';
import { toast } from '@/components/ui/Toast';
import { isApiError } from '@/api/errors';
import { timesProblem, usePrayerTimesConfig, useTodayTimes, type TimesProblem } from '@/features/prayer-times/queries';
import { comingSoon, statusOf, stillToDo } from '@/features/growth/intentions/logic';
import { useHoldsOn, useTasksAhead, useTasksOn, useTasksRecent, useTaskStatuses } from '@/features/growth/intentions/queries';
import { usePlan } from '@/features/growth/intentions/ui/usePlan';
import { routineKeys } from '@/api/routine';
import { useFirstDay } from '@/features/rhythm/queries';
import { changeExcused } from '@/features/routine/mutations';
import { EXCUSED_HREF } from '@/features/routine/routes';
import { aboutToday, askStill, excusedOn } from '@/features/routine/versions';
import { shortDay } from '@/features/routine/words';
import { useOfflineMutation } from '@/sync';
import { routineOn } from '@/features/routine/logic';
import { QiblaButton } from '@/features/qibla/ui/QiblaButton';
import { useQuranKept } from '@/features/worship/queries';
import { useOwnSheets } from '@/features/own/ui/useOwnSheets';
import { rowsOn } from '@/features/own/logic';
import { ScreenTimeToday } from '@/features/pause/ui/ScreenTimeToday';
import { useGoalSheets } from '@/features/routine/ui/useGoalSheets';
import { useRoutineSheets } from '@/features/routine/ui/useRoutineSheets';
import { useDayForRoutine } from '@/features/routine/useDayForRoutine';
import { SaveCodeEarly, useKeyNote } from '@/features/key/KeyNeed';
import { useRemovalNote } from '@/features/key/RemovalSheet';
import { useElsewhereNote } from '@/features/reminders/ui/useElsewhereNote';
import { useReminderNews } from '@/features/reminders/ui/useReminderNews';
import { useReminderOffer, useRemindersRead } from '@/features/reminders/ui/useReminderOffer';
import { keep } from '@/ledger/here';
import { useAuthStore } from '@/store/auth';
import { makeStyles, useTheme } from '@/theme';
import { useServerIds } from '@/features/growth/shared/useServerIds';
import { alsoTodayRows, loggedAnything, versesOf } from './also-today';
import { DayPage } from './DayPage';
import { DayPrayers, usePendingLogs, useLogsState } from './DayPrayers';
import { DayTabs, opensOn, type DayTab } from './DayTabs';
import { dayCount, dayPieces, isEvening, ownThings, routineThings, WHOLE_DAY, type DayPiece, type DayThing } from './day-pieces';
import { addDays, firstName, greeting, isFriday, localDay, longDay, parseDay } from './date';
import { hijriLabel } from '@/features/shared/hijri';
import { loadErrorNote, useHeldError } from '@/features/shared/LoadError';
import { LogElse } from './LogElse';
import { MoreSheet } from './MoreSheet';
import { OtherIbadah } from './OtherIbadah';
import { useParts } from './parts';
import { PastDay, type PastPieces } from './PastDay';
import { QuranToday } from './QuranToday';
import { SlideWays } from './SlideWays';
import { useWeeks, weeksFrom } from './weeks';
import { rhythmKeys } from '@/api/rhythm';
import type { ZoomLevel } from '@/components/ui/day-zoom';
import { placed, putAfter, useMoves } from './moved';
import { useNotes, type TodayNote } from './notes';
import { usePrayerLogging } from './PrayerSheets';
import { buildDay, comingNext, fridayPrayer, nextOpen, rowWords } from './prayers';
import { usePrayerStatuses } from '@/features/shared/prayer-statuses';
import { useDaySummary, useQuietDays } from './queries';
import { useTodayColumns } from './dashboard';
import { useLeftFor } from './useLeftFor';
import { useLastNight } from './useLastNight';
import { useNow } from './useNow';
import { useSteady } from './useSteady';
import { LOG_ROUTES, PRAYER_TIMES_HREF, type LogTarget } from './routes';
import { PAGE_MOVES } from '@/utils/page-moves';
import { withDay } from '@/features/shared/logDay';
import { useDelayed } from '@/features/shared/useDelayed';
import { useShortcut } from '@/components/web/shortcuts';

// PROPOSED (Today has no drawn state for these): the Prayer times page's own words, shorter
const TIMES_NOTICE: Partial<Record<TimesProblem, { title: string; body: string; action: string }>> = {
  notSet: {
    title: 'Your prayer times aren’t set up yet',
    body: 'It takes a minute.',
    action: 'Set up prayer times',
  },
  noLocation: {
    title: 'Add your city to calculate times',
    body: 'It’s used for prayer times and the Qibla, and nothing else.',
    action: 'Add your city',
  },
  manualIncomplete: {
    title: 'One time to go',
    body: 'Today shows them once all five are in.',
    action: 'Prayer times',
  },
};

/** A page that couldn't load says so over the day, and closed, in its last lines. */
function failed(what: string, error: unknown, offline: boolean) {
  const { title, action, ...note } = loadErrorNote(what, error, offline);
  return { ...note, title, action, after: `${title}. ${action}` };
}

/**
 * Today. The whole day as one bar to slide along, then all of the day's
 * worship: the five prayers, with what the person added under them, and the
 * Quran. Beside it one place for the rest that is planned (routine, tasks or
 * goals, one at a time), then screen time and a way to log anything else.
 * Each thing stands in one part only, and everything planned is done in place:
 * ticking, counting, adding a task and holding an intention never leave the page.
 *
 * Its states: Logged (toast), Offline, Sync error (the sync engine's toasts),
 * Prayer details and Not prayed, Add a place, More, Friday, Return, First day
 * and Loading.
 */
export function TodayScreen() {
  const theme = useTheme();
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

  const reminderOffer = useReminderOffer();
  const reminderNews = useReminderNews();
  const remindersRead = useRemindersRead();
  const elsewhere = useElsewhereNote();
  const key = useKeyNote();
  const apart = keep.state((k) => !!k.apart);
  const removal = useRemovalNote();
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
  const own = useOwnSheets(today, summary.data);
  const kept = useQuranKept();
  const parts = useParts({ today, answer: summary.data, summary: routineDay, routine, own });
  const goals = useGoalSheets({ onAddToRoutine: () => routine.add() });
  const changeExcusedM = useOfflineMutation(changeExcused);
  const night = useLastNight(today, now, timesOk, accountStart, routine.calendar);
  const resolve = useServerIds();
  const words = useMemo(() => rowWords(prayers, now, timesOk?.sunrise), [prayers, now, timesOk?.sunrise]);
  const excused = excusedOn(routine.calendar, today);
  const next = timesOk ? comingNext({ prayers, now, tomorrowFajr: timesOk.tomorrowFajr, sunrise: timesOk.sunrise, yesterday: night.prayers, excused: !!excused }) : null;
  // Last night's Isha is a piece of the day for as long as it could be prayed when they came: ticking it doesn't take it away
  const nightWaits = useSteady(night.row?.prayer.status === 'open', !!night.row, today);
  const moves = useMoves(today);
  const pieces = placed(dayPieces({
    prayers: excused ? [] : prayers,
    words,
    onPrayer: logging.onMark,
    onOpenPrayer: logging.onRowPress,
    lastNight: night.row && nightWaits ? { prayer: night.row.prayer, onMark: night.row.onMark, onRowPress: night.row.onRowPress } : null,
    things: [
      ...routineThings(routineOn(routine.items, today, routineDay), resolve, routine.toggle, (r) => routine.openDay(r.item), routine.byHand),
      ...ownThings(rowsOn(own.lists, today, summary.data), today, resolve, own.toggle, (r) => own.openThing(r.list, r.item), own.byHand),
      // One left from an earlier day joins once it's done: it can add to the day and never weigh on it
      ...(tasks.data ?? []).map((t): DayThing => {
        const done = statusOf(t, statusRefs) === 'done';
        return { id: resolve(t.id), name: t.title, part: 'ANY', amount: done ? 1 : 0, done, words: null, onPress: () => plan.toggleTask(t, true), onOpen: () => plan.openTask(t), hand: plan.byHand(t) };
      }),
    ],
  }), moves, resolve);
  /** What the bar shows: today, unless they have gone to another day or stepped back to the weeks. It is today's again when they come back to the page. */
  const [look, setLook] = useState<{ of: string; day: string; level: ZoomLevel }>({ of: today, day: today, level: 0 });
  const shown = look.of === today ? look.day : today;
  const level = look.of === today ? look.level : 0;
  const lookAt = (to: { day?: string; level?: ZoomLevel }) => setLook((l) => ({ of: today, day: to.day ?? (l.of === today ? l.day : today), level: to.level ?? (l.of === today ? l.level : 0) }));
  const lookToday = useCallback(() => setLook({ of: '', day: '', level: 0 }), []);
  useFocusEffect(useCallback(() => lookToday, [lookToday]));
  // Opened again after a while, the app is about today: nobody logs on another day by mistake
  useLeftFor(60_000, lookToday);
  // Another day's things, and the weeks, are read once this page has settled: Today never waits for them
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (logs === 'loading') return undefined;
    const soon_ = setTimeout(() => setSettled(true), 600);
    return () => clearTimeout(soon_);
  }, [logs]);
  const yesterday = addDays(today, -1);
  const oldest = accountStart ?? today;
  const [past, setPast] = useState<PastPieces | null>(null);
  const pastDay = shown === today ? yesterday : shown;
  const pastThings = past && past.day === pastDay ? past : null;
  const pastPieces = pastThings?.pieces ?? null;
  const elsewhen = shown !== today;
  const cells = useWeeks(today, routine.calendar, settled, level > 0);
  // What was logged a moment ago is on its day in the weeks too
  useEffect(() => {
    if (level > 0) void queryClient.invalidateQueries({ queryKey: rhythmKeys.range(weeksFrom(today), today) });
  }, [level, queryClient, today]);
  const go = (target: LogTarget) => {
    // Planned right here; the others open their own log sheet, for the day the page shows
    if (target === 'task') plan.addTask();
    else if (target === 'intention') plan.startHold();
    else if (elsewhen) router.push(withDay(LOG_ROUTES[target], shown));
    else router.push(LOG_ROUTES[target]);
  };

  // What is to do beside worship opens on the tasks while there is one, and stays where they put it for the day
  const listed = useMemo(() => [...carried, ...(tasks.data ?? [])], [carried, tasks.data]);
  const tasksLeft = listed.filter((t) => statusOf(t, statusRefs) !== 'done').length;
  const tasksKnown = !!tasks.data && !!recent && !!statusRefs;
  const partsKnown = logs === 'known' && routine.known;
  const opening = useSteady(opensOn(tasksLeft), tasksKnown, today);
  const [chosen, setChosen] = useState<{ of: string; tab: DayTab } | null>(null);
  const tab = chosen?.of === today ? chosen.tab : opening;
  const chooseTab = (next: DayTab) => setChosen({ of: today, tab: next });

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
  // While the page shows another day, the key does nothing: its circles are that day's
  const waiting = night.row?.prayer.status === 'open' ? night.row : null;
  useShortcut('l', () => (waiting ? waiting.onMark() : due && logging.log(due, 'prayed')), !elsewhen && !!(waiting ?? due));
  // Nobody comes back from days nothing was asked on, nor after beginning again a moment ago
  const back = !apart && quiet && logs === 'known' && !loggedAnything(summary.data) && !excusedOn(routine.calendar, today);
  // Until everything that could be said is known, nothing is: it would push the day down once they have begun
  const allKnown = logs === 'known' && !times.isLoading && !config.isLoading && remindersRead && quiet !== null && routine.known;
  const returning = useSteady(back, allKnown, today);
  const offer = returning ? nextOpen(prayers) : null;
  const timesNotice = problem ? TIMES_NOTICE[problem] : null;
  const timesFailed = !timesNotice && ((!!problem && !times.isFetching) || (timesUnavailable && logs !== 'unknown'));
  // In the order in which they matter: one stands over the day at most (notes.ts)
  const notes = useNotes(
    [
      apart ? key.note : null,
      dayFailed ? { id: `load:today:${today}`, now: true, ...failed('today', dayError, summary.fetchStatus === 'paused'), onAction: () => void summary.refetch() } : null,
      removal,
      returning
        ? {
            id: `welcome:${today}`,
            icon: 'intention',
            tone: 'return',
            title: 'Welcome back',
            words: 'There is nothing to catch up on. Begin wherever you are.',
            ...(offer ? { action: `Log ${offer.label}`, onAction: () => (lookToday(), logging.log(offer, 'prayed')) } : null),
          }
        : null,
      apart ? null : key.note,
      timesNotice
        ? { id: `times:${problem}`, icon: 'clock', title: timesNotice.title, words: timesNotice.body, action: timesNotice.action, onAction: () => router.push(PRAYER_TIMES_HREF), after: timesNotice.action }
        : timesFailed
          ? { id: `load:times:${today}`, now: !dayFailed, ...failed('prayer times', times.error, timesUnavailable), onAction: () => void times.refetch() }
          : null,
      elsewhere,
      friday
        ? {
            id: `friday:${today}`,
            icon: 'moon',
            tone: 'sacred',
            title: 'It’s Jumu’ah',
            words: user?.sex === 'FEMALE' ? 'Surah Al-Kahf and salawat on the Prophet ﷺ, if you’d like.' : 'Surah Al-Kahf, salawat on the Prophet ﷺ, and going early.',
          }
        : null,
      // Nobody is offered anything on their first day, or on the day they come back
      timesOk && !firstDay && !returning ? (reminderOffer ?? reminderNews) : null,
    ].filter((n): n is TodayNote => n !== null),
    allKnown,
    today
  );
  if (loadingFirst) return showLoader ? <TodayLoading /> : <View style={styles.blank} />;

  const rows = alsoTodayRows(summary.data);
  const name = firstName(user?.displayName);
  let i = 0;

  // Drawn in screen order where they're placed, so the blocks enter one after another as on the phone
  const undo = (message: string, back: () => void) => toast.show({ message, action: 'Undo', onAction: back });
  const fill = (p: DayPiece, stop: number) => {
    const back = p.to?.(stop);
    if (back) undo(`${p.name}: ${p.stops[stop]!.words}`, back);
  };
  /** Swept over together: said once, and taken back together. */
  const several = (all: DayPiece[]) => {
    const backs = all.flatMap((p) => p.to?.(p.stops.length - 1) ?? []);
    if (backs.length) undo(backs.length === 1 ? `${all[0]!.name} is done` : `${backs.length} things are done`, () => backs.forEach((b) => b()));
  };
  const moveTo = (p: DayPiece, after: string | null) => {
    const back = putAfter(today, p.id, after);
    const all = placed(pieces, [{ id: p.id, after }]);
    const behind = all.slice(0, all.findIndex((x) => x.id === p.id)).reverse().find((x) => x.prayer);
    undo(behind ? `${p.name} is after ${behind.name} today` : `${p.name} is first today`, back);
  };
  // Someone back after a while is welcomed, and not told how much there is
  const count = returning ? { number: null, words: '' } : dayCount(pieces, isEvening(now));
  const inBar = shown === today ? pieces : (pastPieces ?? []);
  const cellOf = cells?.findIndex((c) => c.day === shown) ?? -1;
  const canBack = settled && !firstDay && shown > oldest && (shown === today ? pastPieces !== null : true);
  const slideBlock = () =>
    pieces.length ? (
      <Enter index={i++} style={[styles.over, columns && styles.slideWide, logs === 'loading' && styles.waits]}>
        <DaySlide
          key={`${today} ${logs === 'loading'}`}
          day={shown}
          dayName={shown === today ? null : shown === yesterday ? 'Yesterday' : longDay(shown)}
          onToday={() => lookAt({ day: today, level: 0 })}
          waits={shown !== today && !pastPieces}
          days={cells && cellOf >= 0 ? { cells, shown: cellOf, level, onLevel: (to) => lookAt({ level: to }), onDay: (day) => lookAt({ day }) } : null}
          onRoll={(way) => lookAt({ day: addDays(shown, way) })}
          before={canBack}
          after={shown < today}
          more={
            <SlideWays
              pieces={inBar}
              isToday={shown === today}
              level={level}
              before={canBack}
              onSeveral={several}
              onMove={moveTo}
              onYesterday={() => lookAt({ day: yesterday, level: 0 })}
              onLevel={(to) => lookAt({ level: to })}
            />
          }
          pieces={inBar}
          onPress={(p) => p.onPress()}
          onOpen={(p) => p.onOpen()}
          onFill={fill}
          onSeveral={several}
          onMove={moveTo}
          next={next}
          count={shown === today ? count : { number: null, words: '' }}
          whole={shown === today ? WHOLE_DAY : { title: 'Everything that day is done', words: 'May Allah accept it' }}
        />
      </Enter>
    ) : null;
  const worship = parts.ibadah.items.length > 0;
  const dayBlock = () => (
    <Enter index={i++} style={styles.section}>
      <SectionTitle action={<QiblaButton />}>{worship ? 'Ibadah today' : 'Salah today'}</SectionTitle>
      <DayPrayers
        state={logs}
        prayers={prayers}
        words={words}
        logging={logging}
        before={night.row}
        footer={worship ? <OtherIbadah part={parts.ibadah} ready={partsKnown} day={today} /> : null}
      />
    </Enter>
  );
  const quranBlock = () => (
    <Enter index={i++}>
      <QuranToday
        place={kept.data?.places[0]}
        part={parts.quran}
        verses={versesOf(summary.data)}
        ready={partsKnown}
        day={today}
      />
    </Enter>
  );
  const about = aboutToday(routine.calendar, today);
  const still = askStill(excused, today) ? excused : null;
  // Nothing to say until the device knows whether there is a routine
  const tabsBlock = () =>
    !routine.known ? null : (
      <Enter index={i++} style={styles.blocks}>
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
        <DayTabs
          tab={tab}
          onTab={chooseTab}
          day={today}
          now={now}
          counts={count.words === 'left'}
          ready={partsKnown}
          routine={{
            part: parts.routine,
            begun: routine.items.some((r) => !r.archivedAt),
            about: about && { ...about, onPress: () => router.push(about.href) },
            onAdd: () => routine.add(),
          }}
          tasks={{ all: listed, left: tasksLeft, soon, ready: tasksKnown }}
          goals={goals}
          holds={holds}
          plan={plan}
        />
      </Enter>
    );
  // The hadith of the day has its place before this one, once its texts are here (feat/hadith-of-the-day)
  const phoneBlock = () => <ScreenTimeToday />;
  const logBlock = () => (
    <Enter index={i++}>
      <LogElse rows={rows} title={firstDay && !rows.length ? 'Log something' : 'Log something else'} onLog={() => setMoreOpen(true)} />
    </Enter>
  );

  return (
    <>
      <TabScreen
        webWidth="content"
        gap={6}
        // A tap that only stops the page opens nothing on the bar
        scrollProps={PAGE_MOVES}
        overline={`${longDay(today)} · ${hijriLabel(today)}`}
        title={name ? `${greeting(now)}, ${name}` : greeting(now)}
      >
        <NoteStrip note={notes.over} onClose={notes.close} gap={theme.space[6]} />
        {slideBlock()}
        {elsewhen ? (
          <DayPage day={shown} yesterday={shown === yesterday} past={pastThings} tab={tab} onTab={chooseTab} now={now} columns={columns} onToday={() => lookAt({ day: today, level: 0 })} onLog={() => setMoreOpen(true)} />
        ) : columns ? (
          <View style={styles.grid} testID="today-columns">
            <View style={styles.column}>
              {dayBlock()}
              {quranBlock()}
            </View>
            <View style={styles.column} testID="today-secondary">
              {tabsBlock()}
              {phoneBlock()}
              {logBlock()}
            </View>
          </View>
        ) : (
          <>
            {dayBlock()}
            {quranBlock()}
            {tabsBlock()}
            {phoneBlock()}
            {logBlock()}
          </>
        )}
        {notes.after.map((n) => (
          <LinkButton key={n.id} variant="caption" align="center" onPress={n.onAction!}>
            {n.after}
          </LinkButton>
        ))}
        <SaveCodeEarly />
      </TabScreen>

      {key.sheet}

      {logging.sheets}
      {night.sheets}
      {plan.sheets}
      {routine.sheets}
      {own.sheets}
      {goals.sheets}
      {settled && !firstDay && pastDay >= oldest ? <PastDay key={pastDay} day={pastDay} onPieces={setPast} /> : null}
      <MoreSheet
        visible={moreOpen}
        past={elsewhen ? (shown === yesterday ? 'yesterday' : longDay(shown)) : null}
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
  // On a wide window it stays as long as a hand would reach along it
  slideWide: { width: '100%', maxWidth: 640 },
  // The day's logs are on their way: it has its room, and doesn't say yet what isn't done
  waits: { opacity: 0 },
  // What a hand takes out of the bar hangs over what is under it
  over: { zIndex: 1 },
  // Two equal columns, each stacking its sections as the page does; both start with a heading, so their cards line up
  grid: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space[8] },
  column: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, gap: t.space[6] },
}));
