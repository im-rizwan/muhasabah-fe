import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { useQueries } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { StatCard } from '@/components/ui/StatCard';
import { quranKeys, readAll, worshipApi, type QuranLog } from '@/api/worship';
import { useOfflineMutation } from '@/sync';
import { makeStyles } from '@/theme';
import { hijriMonthName } from '@/features/shared/hijri';
import { hijriMonthSoFar, monthOf, monthRange, oldestLogDay, shiftMonth, shownMonths, today, type Day } from '@/features/shared/dates';
import { useFirstLogDay } from '@/features/rhythm/queries';
import { canLogOn } from '@/features/shared/dayOne';
import { clearQuran, logQuran, updateQuran, type QuranVars } from '../mutations';
import { useQuranActivityTypes, useQuranCount, useQuranRange, useSurahs } from '../queries';
import { figure, groupByDay, juzFor, orderedActivities, quranRowSubtitle, quranRowTitle, quranStats, quranToast, suggestedJuz } from '../quran';
import { emptyQuranDraft, useQuranDraft, type QuranDraft } from '../quranDraft';
import { QuranDoors } from '@/features/quran/ui/QuranDoors';
import { spanOf } from '@/quran/places';
import { DiaryList } from '@/features/shared/DiaryList';
import { MonthHistory } from '@/features/shared/MonthHistory';
import { DayPickerSheet } from '@/features/shared/DayPickerSheet';
import { LoadError } from '@/features/shared/LoadError';
import { JuzSheet, QuranLogSheet } from './QuranSheets';
import { retryLoad, useSectionLoad } from '@/features/shared/sectionLoad';
import { SectionSkeleton } from '@/features/shared/SectionSkeleton';
import { useDelayed } from '@/features/shared/useDelayed';
import { useSheetFlow } from '@/features/shared/useSheetFlow';

type Sheets = 'log' | 'juz' | 'day';

/** Worship › Quran (06-quran): what was read this Hijri month, and every reading by day. */
export function QuranSection({ startLogging, startDay, onStarted }: { /** Open the log sheet straight away (Today's Quran tile). */ startLogging?: boolean; /** The past day it is for. */ startDay?: Day; onStarted?: () => void }) {
  const styles = useStyles();
  const flow = useSheetFlow<Sheets>();
  const [monthCount, setMonthCount] = useState(1);
  const [draft, setDraft] = useState<QuranDraft>(() => emptyQuranDraft(today()));
  const navAfterClose = useRef(false);
  const showSheet = flow.show;

  const surahs = useSurahs();
  const activities = useQuranActivityTypes();
  const hijri = hijriMonthSoFar(today());
  const stats = useQuranRange(hijri.startDate, hijri.endDate);
  // Readings in the past year: the empty state is only for someone who has none (review-m3 note 3)
  const pastYear = useQuranCount(oldestLogDay(), today());

  const months = shownMonths(monthCount);
  const ranges = useQueries({
    queries: months.map((m) => {
      const r = monthRange(m);
      return { queryKey: quranKeys.range(r.startDate, r.endDate), queryFn: () => readAll(worshipApi.quranLogs, r) };
    }),
  });
  const current = ranges[0];
  const logs = useMemo(() => ranges.flatMap((q) => (q.data as QuranLog[] | undefined) ?? []), [ranges]);
  const groups = useMemo(() => groupByDay(logs), [logs]);

  const create = useOfflineMutation(logQuran);
  const update = useOfflineMutation(updateQuran);
  const clear = useOfflineMutation(clearQuran);

  const ordered = useMemo(() => orderedActivities(activities.data), [activities.data]);
  const surahOf = useCallback((n: number | null) => (n ? surahs.data?.find((s) => s.number === n) : undefined), [surahs.data]);

  // Back from "Choose a surah": the form opens again with the surah chosen
  useFocusEffect(
    useCallback(() => {
      // Wait for the surahs, so the juz can be suggested from the one chosen
      if (!surahs.data) return;
      const back = useQuranDraft.getState().take();
      if (!back) return;
      const s = surahOf(back.draft.surahNumber);
      setDraft({ ...back.draft, juz: back.surahChanged ? suggestedJuz(s) : juzFor(s, back.draft.juz) });
      showSheet('log');
    }, [surahs.data, surahOf, showSheet])
  );

  const loads = [current, activities];
  const { pending, error: loadError } = useSectionLoad(loads);
  const showSkeleton = useDelayed(pending);

  function openNew(day: Day = today()) {
    const first = ordered[0];
    setDraft({ ...emptyQuranDraft(day), activityId: first?.id ?? null });
    flow.show('log');
  }

  // Opened from Today's tile: once what you can do with the Quran is known, or known not to come (offline)
  const settled = !!activities.data || activities.isError || activities.fetchStatus === 'paused';
  useEffect(() => {
    if (!startLogging || !settled) return;
    openNew(startDay);
    onStarted?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startLogging, settled]);

  function openEdit(l: QuranLog) {
    const day = l.date.slice(0, 10);
    setDraft({ id: l.id, prevDate: day, activityId: l.quranActivityTypeId, surahNumber: l.surahNumber, verses: l.versesCount, from: spanOf(l.versesCount, l.fromVerse, l.toVerse)?.from ?? null, juz: l.juzzNumber, date: day });
    flow.show('log');
  }

  function chooseSurah() {
    useQuranDraft.getState().park(draft);
    navAfterClose.current = true;
    flow.close();
  }

  function onClosed() {
    if (navAfterClose.current) {
      navAfterClose.current = false;
      router.push({ pathname: '/quran/surah', params: draft.surahNumber ? { current: String(draft.surahNumber) } : {} });
      return;
    }
    flow.onClosed();
  }

  function varsOf(d: QuranDraft): QuranVars | null {
    const s = surahOf(d.surahNumber);
    const activity = ordered.find((a) => a.id === d.activityId);
    if (!s || !activity) return null;
    return {
      date: d.date,
      ...(d.prevDate ? { prevDate: d.prevDate } : {}),
      surahNumber: s.number,
      surahName: s.name,
      quranActivityTypeId: activity.id,
      activity,
      versesCount: d.verses,
      ...(d.from ? { fromVerse: d.from, toVerse: d.from + d.verses - 1 } : {}),
      juzzNumber: d.juz,
    };
  }

  function save() {
    const vars = varsOf(draft);
    if (!vars) return;
    flow.close();
    if (draft.id) {
      const before = logs.find((l) => l.id === draft.id);
      const id = draft.id;
      update.mutate(
        { ...vars, id },
        before
          ? {
              toast: {
                // PROPOSED: the design shows no toast after an edit; Undo puts the reading back as it was
                message: 'Changes saved',
                keepUndo: true, // an edit keeps its Undo offline (PROPOSED)
                action: 'Undo',
                onAction: () =>
                  update.mutate(
                    {
                      id,
                      date: before.date.slice(0, 10),
                      prevDate: vars.date,
                      surahNumber: before.surahNumber,
                      surahName: before.surahName,
                      quranActivityTypeId: before.quranActivityTypeId,
                      activity: ordered.find((a) => a.id === before.quranActivityTypeId),
                      versesCount: before.versesCount,
                      fromVerse: before.fromVerse,
                      toVerse: before.toVerse,
                      juzzNumber: before.juzzNumber,
                    },
                    { toast: null }
                  ),
              },
            }
          : { toast: null }
      );
      return;
    }
    const { clientId } = create.mutate(vars, {
      toast: {
        message: quranToast(vars.versesCount, vars.surahName),
        offline: `${vars.surahName} logged`, // QR-Offline
        action: 'Undo',
        onAction: () => clear.mutate({ id: clientId, date: vars.date }, { toast: null }),
      },
    });
  }

  function clearLog() {
    const before = logs.find((l) => l.id === draft.id);
    flow.close();
    if (!before) return;
    const date = before.date.slice(0, 10);
    // PROPOSED
    const message = `${before.surahName} cleared`;
    clear.mutate(
      { id: before.id, date },
      {
        // More than a year back the API refuses to log it again, so Undo would lose it: no Undo,
        // and the sheet said so before the clear (review-m3b note 2)
        toast: !canLogOn(date)
          ? { message }
          : {
              message,
              action: 'Undo',
              onAction: () =>
                create.mutate(
                  {
                    date,
                    surahNumber: before.surahNumber,
                    surahName: before.surahName,
                    quranActivityTypeId: before.quranActivityTypeId,
                    activity: ordered.find((a) => a.id === before.quranActivityTypeId),
                    versesCount: before.versesCount,
                    fromVerse: before.fromVerse,
                    toVerse: before.toVerse,
                    juzzNumber: before.juzzNumber,
                    notes: before.notes ?? null,
                  },
                  { toast: null }
                ),
            },
      }
    );
  }


  const oldest = useFirstLogDay();
  const prev = shiftMonth(months[months.length - 1], -1);
  const canShowMore = prev >= monthOf(oldest);
  const loadingMore = ranges.length > 1 && ranges[ranges.length - 1].isPending;
  const s = surahOf(draft.surahNumber);
  const figures = quranStats(stats.data ?? []);
  const hijriName = hijriMonthName(hijri.month);
  const empty = !pending && logs.length === 0 && figures.verses === 0 && pastYear.data === 0;

  const sheets = (
    <>
      <QuranLogSheet
        visible={flow.is('log')}
        draft={draft}
        onDraft={setDraft}
        activities={ordered}
        surah={s}
        onChooseSurah={chooseSurah}
        onChooseJuz={() => flow.swap('juz')}
        onChooseDay={() => flow.swap('day')}
        onSave={save}
        onClear={clearLog}
        onClose={flow.close}
        onClosed={onClosed}
      />
      <JuzSheet
        visible={flow.is('juz')}
        surah={s}
        value={draft.juz}
        onDone={(juz) => {
          setDraft((d) => ({ ...d, juz }));
          flow.swap('log');
        }}
        onClose={() => flow.swap('log')}
        onClosed={flow.onClosed}
      />
      <DayPickerSheet
        visible={flow.is('day')}
        value={draft.date}
        onChoose={(date: Day) => {
          setDraft((d) => ({ ...d, date }));
          flow.swap('log');
        }}
        onClose={() => flow.swap('log')}
        onClosed={flow.onClosed}
      />
    </>
  );

  // Reading here logs itself, with a press. This is for a mushaf in the hand, listening, and what was read elsewhere
  const logButton = (
    <Button variant="secondary" size="lg" icon="plus" block onPress={() => openNew()}>
      Log by hand
    </Button>
  );

  if (loadError) {
    // Offline on a cold start (or a failed load): it still logs, with the surahs and
    // activities kept on the device (flows/00 "Offline: logging still works")
    return (
      <>
        <QuranDoors />
        <LoadError what="Quran" error={loadError} onRetry={() => retryLoad([...loads, surahs, stats, pastYear])} />
        {logButton}
        {sheets}
      </>
    );
  }
  if (pending)
    return (
      <>
        <QuranDoors />
        {showSkeleton ? <SectionSkeleton stats button rows={4} /> : null}
      </>
    );

  if (empty) {
    return (
      <>
        <QuranDoors />
        <EmptyState icon="quran" title="Your time with the Quran gathers here">
          Read here and log it with one press, or write down what you read, memorised or listened to elsewhere.
        </EmptyState>
        {logButton}
        {sheets}
      </>
    );
  }

  return (
    <>
      <QuranDoors />
      <View style={styles.stats}>
        <StatCard value={figure(figures.verses)} label={`Verses this ${hijriName}`} style={styles.flex} />
        <StatCard value={figure(figures.surahs)} label={`Surahs this ${hijriName}`} style={styles.flex} />
      </View>
      {groups.length ? null : logButton}
      <DiaryList
        groups={groups}
        action={
          <Button variant="quiet" size="sm" onPress={() => openNew()}>
            Log by hand
          </Button>
        }
        row={(l) => ({
          key: l.id,
          title: quranRowTitle(l),
          subtitle: quranRowSubtitle(l, ordered.find((a) => a.id === l.quranActivityTypeId)),
          onPress: () => openEdit(l),
        })}
      />
      <MonthHistory months={months} next={canShowMore ? prev : null} loading={loadingMore} onShowNext={() => setMonthCount((c) => c + 1)} />
      {sheets}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  stats: { flexDirection: 'row', gap: t.space[3] },
  flex: { flex: 1 },
}));
