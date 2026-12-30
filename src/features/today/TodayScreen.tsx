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
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Loader } from '@/components/ui/Loader';
import { Notice } from '@/components/ui/Notice';
import { NoteStrip } from '@/components/ui/NoteStrip';
import { QuickLog } from '@/components/ui/QuickLog';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Text } from '@/components/ui/Text';
import { LinkButton } from '@/components/ui/TextLink';
import { toast } from '@/components/ui/Toast';
import { isApiError } from '@/api/errors';
import { timesProblem, usePrayerTimesConfig, useTodayTimes, type TimesProblem } from '@/features/prayer-times/queries';
import { comingSoon, dayCaption, holdSpanLabel, statusOf, stillToDo } from '@/features/growth/intentions/logic';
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
import { goalsForToday, routineOn } from '@/features/routine/logic';
import { GoalsToday } from '@/features/routine/ui/GoalsToday';
import { AheadLine } from '@/features/ahead/ui/AheadCard';
import { QiblaButton } from '@/features/qibla/ui/QiblaButton';
import { readHref } from '@/features/quran/routes';
import { useQuranKept } from '@/features/worship/queries';
import { spanWords } from '@/features/worship/quran';
import { surah as surahOf } from '@/ledger/catalogue';
import { RoutineList } from '@/features/routine/ui/RoutineList';
import { StartSmallCard } from '@/features/routine/ui/StartSmallCard';
import { OwnDay } from '@/features/own/ui/OwnLists';
import { useOwnSheets } from '@/features/own/ui/useOwnSheets';
import { rowsOn } from '@/features/own/logic';
import { PAUSE_HREF } from '@/features/navigation';
import { canPause } from '@/features/pause/phone';
import { isEvening as looksBack, LookBack, screenTimeNote, usePhoneDay } from '@/features/pause/ui/LookBack';
import { closeNote } from '@/features/shared/closed-notes';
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
import { alsoTodayRows, loggedAnything } from './also-today';
import { DayPrayers, usePendingLogs, useLogsState } from './DayPrayers';
import { dayCount, dayPieces, isEvening, ownThings, routineThings, WHOLE_DAY, type DayPiece, type DayThing } from './day-pieces';
import { addDays, dayOf, firstName, greeting, isFriday, localDay, longDay, parseDay } from './date';
import { hijriLabel } from '@/features/shared/hijri';
import { loadErrorNote, useHeldError } from '@/features/shared/LoadError';
import { MoreSheet } from './MoreSheet';
import { PastDay, type PastPieces } from './PastDay';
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
import { useLastNight } from './useLastNight';
import { useNow } from './useNow';
import { useSteady } from './useSteady';
import { useSwept } from './useSwept';
import { LOG_ROUTES, PRAYER_TIMES_HREF, SEE_ROUTES, QUICK_TILES, type LogTarget } from './routes';
import { PAGE_MOVES } from '@/utils/page-moves';
import { useDelayed } from '@/features/shared/useDelayed';
import { useShortcut } from '@/components/web/shortcuts';

// PROPOSED (Today has no drawn state for these): the Prayer times page's own words, shorter
/** The note about screen time, by which it is remembered once closed. */
const SCREEN_TIME = 'screen-time';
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

const NONE: DayPiece[] = [];

/** A page that couldn't load says so over the day, and closed, in its last lines. */
function failed(what: string, error: unknown, offline: boolean) {
  const { title, action, ...note } = loadErrorNote(what, error, offline);
  return { ...note, title, action, after: `${title}. ${action}` };
}

/**
 * Today. The whole day as one bar to slide along, then the five prayers to
 * tick off, the person's routine, what there is to do today and in the next few days,
 * their goals, the intentions being held, and the rest of what can be logged.
 * Everything planned is done in place: ticking, counting, adding a task and
 * holding an intention never leave the page.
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
    day: today,
    onAnswer: logging.answer,
    prayers: excused ? [] : prayers,
    words,
    onPrayer: logging.onMark,
    onOpenPrayer: logging.onRowPress,
    lastNight: night.row && nightWaits ? { prayer: night.row.prayer, onMark: night.row.onMark, onRowPress: night.row.onRowPress, answer: night.row.answer } : null,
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
  useFocusEffect(useCallback(() => () => setLook({ of: '', day: '', level: 0 }), []));
  // Another day's things, and the weeks, are read once this page has settled: Today never waits for them
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (logs === 'loading') return undefined;
    const soon_ = setTimeout(() => setSettled(true), 600);
    return () => clearTimeout(soon_);
  }, [logs]);
  const yesterday = addDays(today, -1);
  const oldest = accountStart ?? today;
  /** The days gone by whose things are known, by their day. */
  const [past, setPast] = useState<Readonly<Record<string, DayPiece[]>>>({});
  const known = useCallback(({ day, pieces: its }: PastPieces) => setPast((all) => ({ ...all, [day]: its })), []);
  const hasBefore = !firstDay && shown > oldest;
  // Made ready before a finger asks for them: the day before the one in the bar, that one itself, and the one after it
  const pastDays = [addDays(shown, 1), shown, addDays(shown, -1)].filter((d) => d < today && d >= oldest && !firstDay && (settled || shown !== today));
  const pastPieces = shown === today ? null : (past[shown] ?? null);
  const nameOf = (d: string) => (d === today ? 'Today' : d === yesterday ? 'Yesterday' : longDay(d));
  // Swept over together: said once, and taken back together. The prayers in it are asked about first
  const swept = useSwept(shown === today ? pieces : (pastPieces ?? NONE));
  const cells = useWeeks(today, routine.calendar, settled, level > 0);
  // What was logged a moment ago is on its day in the weeks too
  useEffect(() => {
    if (level > 0) void queryClient.invalidateQueries({ queryKey: rhythmKeys.range(weeksFrom(today), today) });
  }, [level, queryClient, today]);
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
  // Nobody comes back from days nothing was asked on, nor after beginning again a moment ago
  const back = !apart && quiet && logs === 'known' && !loggedAnything(summary.data) && !excusedOn(routine.calendar, today);
  // Until everything that could be said is known, nothing is: it would push the day down once they have begun
  // Undefined while it's being read. Null for someone who hasn't set screen time up, or whose phone can't
  const phone = usePhoneDay(canPause && looksBack(now));
  const phoneRead = !canPause || !looksBack(now) || phone !== undefined;
  const allKnown = phoneRead && logs === 'known' && !times.isLoading && !config.isLoading && remindersRead && quiet !== null && routine.known;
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
            ...(offer ? { action: `Log ${offer.label}`, onAction: () => logging.log(offer, 'prayed') } : null),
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
      phone === null && !firstDay && !returning
        ? {
            id: SCREEN_TIME,
            icon: 'phone',
            ...screenTimeNote,
            // Looked at once, it has said what it is there for
            onAction: () => {
              closeNote(SCREEN_TIME, null);
              router.push(PAUSE_HREF);
            },
          }
        : null,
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
  /** Done by hand, or by a screen reader's action, or taken back. What is only done or not is far from its row here, so its Undo comes with the words, as a prayer's does. */
  const did = (p: DayPiece) => {
    if (!p.to || p.stops.length !== 2) return p.onPress();
    const taken = p.state === 'done';
    undo(taken ? `${p.name} is taken back` : `${p.name} is done`, p.to(taken ? 0 : 1));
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
  const beside = (way: -1 | 1) => {
    const d = addDays(shown, way);
    return { day: d, name: nameOf(d), pieces: d === today ? pieces : pastDays.includes(d) ? (past[d] ?? null) : null };
  };
  const slideBlock = () =>
    pieces.length ? (
      <Enter index={i++} style={[styles.over, columns && styles.slideWide, logs === 'loading' && styles.waits]}>
        <DaySlide
          key={`${today} ${logs === 'loading'}`}
          day={shown}
          dayName={shown === today ? null : nameOf(shown)}
          onToday={() => lookAt({ day: today, level: 0 })}
          waits={shown !== today && !pastPieces}
          days={cells && cellOf >= 0 ? { cells, shown: cellOf, level, onLevel: (to) => lookAt({ level: to }), onDay: (day) => lookAt({ day }) } : null}
          onRoll={(way) => lookAt({ day: addDays(shown, way) })}
          before={hasBefore ? beside(-1) : null}
          after={shown < today ? beside(1) : null}
          more={
            <SlideWays
              pieces={inBar}
              isToday={shown === today}
              level={level}
              before={hasBefore}
              after={shown < today}
              onSeveral={swept.several}
              onMove={moveTo}
              onBeside={(way) => lookAt({ day: addDays(shown, way), level: 0 })}
              onLevel={(to) => lookAt({ level: to })}
            />
          }
          pieces={inBar}
          onPress={did}
          onOpen={(p) => p.onOpen()}
          onFill={fill}
          onSeveral={swept.several}
          onMove={moveTo}
          next={next}
          count={shown === today ? count : { number: null, words: '' }}
          whole={shown === today ? WHOLE_DAY : { title: 'Everything that day is done', words: 'May Allah accept it' }}
        />
      </Enter>
    ) : null;
  const dayBlock = () => (
    <Enter index={i++} style={styles.section}>
      <SectionTitle action={<QiblaButton />}>Salah today</SectionTitle>
      <DayPrayers state={logs} prayers={prayers} words={words} logging={logging} before={night.row} />
    </Enter>
  );
  // Drawn by itself, and only for someone who set screen time up
  const backBlock = () => (phone ? <LookBack phone={phone} prayers={prayers} quran={summary.data?.quran ?? []} /> : null);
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
  // What is for today, and what was logged: a list with neither says nothing here
  const ownBlock = () =>
    rowsOn(own.lists, today, summary.data).length ? (
      <Enter index={i++}>
        <OwnDay own={own} />
      </Enter>
    ) : null;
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
        // A tap that only stops the page opens nothing on the bar
        scrollProps={PAGE_MOVES}
        overline={`${longDay(today)} · ${hijriLabel(today)}`}
        title={name ? `${greeting(now)}, ${name}` : greeting(now)}
      >
        <NoteStrip note={notes.over} onClose={notes.close} gap={theme.space[6]} />
        {slideBlock()}
        {columns ? (
          <View style={styles.grid} testID="today-columns">
            <View style={styles.column}>
              {dayBlock()}
              {backBlock()}
              {goalsBlock()}
              {intentionsBlock()}
            </View>
            <View style={styles.column} testID="today-secondary">
              {routineBlock()}
              {ownBlock()}
              {tasksBlock()}
              {alsoBlock()}
            </View>
          </View>
        ) : (
          <>
            {dayBlock()}
            {backBlock()}
            {routineBlock()}
            {ownBlock()}
            {tasksBlock()}
            {goalsBlock()}
            {intentionsBlock()}
            {alsoBlock()}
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
      {swept.sheet}
      {night.sheets}
      {plan.sheets}
      {routine.sheets}
      {own.sheets}
      {goals.sheets}
      {pastDays.map((d) => (
        <PastDay key={d} day={d} onPieces={known} />
      ))}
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
  // On a wide window it stays as long as a hand would reach along it
  slideWide: { width: '100%', maxWidth: 640 },
  // The day's logs are on their way: it has its room, and doesn't say yet what isn't done
  waits: { opacity: 0 },
  // What a hand takes out of the bar hangs over what is under it
  over: { zIndex: 1 },
  words: { paddingHorizontal: t.space[1], paddingBottom: t.space[1] },
  // Two equal columns, each stacking its sections as the page does; both start with a heading, so their cards line up
  grid: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space[8] },
  column: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, gap: t.space[6] },
}));
