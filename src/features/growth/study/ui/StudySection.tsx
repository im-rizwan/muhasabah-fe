import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { StatCard } from '@/components/ui/StatCard';
import { dayOf, type ListItem, type StudyLog } from '@/api/growth';
import { useOfflineMutation } from '@/sync';
import { makeStyles } from '@/theme';
import type { GrowthSectionProps } from '../../sections';
import { AddItemSheet } from '../../shared/AddItemSheet';
import { monthName, monthOf, today, type Day } from '@/features/shared/dates';
import { DayPickerSheet } from '@/features/shared/DayPickerSheet';
import { formatTotal, groupByDay, pickerItems } from '../../shared/format';
import { LoadError } from '@/features/shared/LoadError';
import { SectionSkeleton } from '@/features/shared/SectionSkeleton';
import { retryLoad, sectionLoad } from '@/features/shared/sectionLoad';
import { MonthHistory, useMonthPaging } from '@/features/shared/MonthHistory';
import { useDelayed } from '@/features/shared/useDelayed';
import { resolveId, useServerIds } from '../../shared/useServerIds';
import { useSheetFlow } from '@/features/shared/useSheetFlow';
import { newLogDay } from '@/features/shared/logDay';
import { STUDY_DEFAULT_MINS, studyLoggedToast, studyStats, studySubtitle } from '../logic';
import { studyMutations, type StudyVars } from '../mutations';
import { useGrowthList, useStudyLogs } from '../queries';
import { MinutesSheet } from './MinutesSheet';
import { StudySheet, type StudyDraft } from './StudySheet';

type Sheets = 'log' | 'day' | 'subject' | 'mode' | 'minutes';

/** A new log follows the newest one (same subject, way and time), or starts with the first chips. */
export function newStudyDraft(date: Day, logs: StudyLog[] | undefined, subjects: ListItem[], modes: ListItem[]): StudyDraft {
  const last = logs?.[0];
  const subject = (last && subjects.find((s) => s.id === last.subjectId)) ?? subjects[0];
  const mode = (last && modes.find((m) => m.id === last.studyModeId)) ?? modes[0];
  return {
    id: null,
    prevDate: null,
    subjectId: subject?.id ?? null,
    subjectName: subject?.name ?? '',
    studyModeId: mode?.id ?? null,
    studyModeName: mode?.name ?? '',
    durationMins: last?.durationMins ?? STUDY_DEFAULT_MINS,
    date,
    notes: '',
  };
}

function draftOf(l: StudyLog): StudyDraft {
  return {
    id: l.id,
    prevDate: dayOf(l.date),
    subjectId: l.subjectId,
    subjectName: l.subject?.name ?? '',
    studyModeId: l.studyModeId,
    studyModeName: l.studyMode?.name ?? '',
    durationMins: l.durationMins,
    date: dayOf(l.date),
    notes: l.notes ?? '',
  };
}

function varsOf(d: StudyDraft): StudyVars {
  return {
    subjectId: d.subjectId!,
    subjectName: d.subjectName,
    studyModeId: d.studyModeId!,
    studyModeName: d.studyModeName,
    durationMins: d.durationMins,
    date: d.date,
    notes: d.notes.trim() || null,
  };
}

/**
 * Growth › Study (GR-Study, -empty, -loading, -logged, GR-Offline): time studied
 * this month and subjects this year (cumulative, no goal), the log button, then
 * the logs by day. Rows open the same sheet with Save changes and Clear this log.
 * Takes `startLogging="1"` (`/growth?section=study&log=1`).
 */
export function StudySection({ startLogging, onStarted }: GrowthSectionProps) {
  const styles = useStyles();
  const flow = useSheetFlow<Sheets>();
  const logs = useStudyLogs();
  const subjects = useGrowthList('islamic-study-subjects');
  const modes = useGrowthList('study-modes');
  const create = useOfflineMutation(studyMutations.create);
  const update = useOfflineMutation(studyMutations.update);
  const clear = useOfflineMutation(studyMutations.clear);

  const [draftState, setDraft] = useState<StudyDraft>(() => newStudyDraft(today(), undefined, [], []));
  // A subject or way just added (or a log made offline) holds its local id until it syncs
  const resolve = useServerIds();
  const draft = useMemo(
    () => ({
      ...draftState,
      id: resolveId(resolve, draftState.id),
      subjectId: resolveId(resolve, draftState.subjectId),
      studyModeId: resolveId(resolve, draftState.studyModeId),
    }),
    [draftState, resolve]
  );
  // The chosen chips stay on show when their list doesn't hold them: an item archived since
  // (a log being edited) or one just added while the list isn't on the device (offline)
  const subjectChips = pickerItems(subjects.data, draft.subjectId ? { id: draft.subjectId, name: draft.subjectName } : null);
  const modeChips = pickerItems(modes.data, draft.studyModeId ? { id: draft.studyModeId, name: draft.studyModeName } : null);

  const groups = useMemo(() => groupByDay(logs.data ?? [], (l) => dayOf(l.date)), [logs.data]);
  const { shown, months, next, showNext } = useMonthPaging(groups, (g) => g.day);
  const stats = useMemo(() => studyStats(logs.data ?? []), [logs.data]);

  const loads = [logs, subjects, modes];
  const { pending, error: loadError } = sectionLoad(loads);
  const showSkeleton = useDelayed(pending);

  function openNew() {
    setDraft(newStudyDraft(newLogDay(), logs.data, pickerItems(subjects.data), pickerItems(modes.data)));
    flow.show('log');
  }

  useEffect(() => {
    if (startLogging && !pending) {
      openNew();
      onStarted?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startLogging, pending]);

  function save() {
    if (!draft.subjectId || !draft.studyModeId) return;
    flow.close();
    const vars = varsOf(draft);
    if (draft.id) {
      const before = logs.data?.find((l) => l.id === draft.id);
      const id = draft.id;
      update.mutate(
        { ...vars, id, prevDate: draft.prevDate ?? draft.date },
        before
          ? {
              toast: {
                message: 'Changes saved',
                keepUndo: true, // an edit keeps its Undo offline (PROPOSED)
                action: 'Undo',
                onAction: () => update.mutate({ ...varsOf(draftOf(before)), id, prevDate: vars.date }, { toast: null }),
              },
            }
          : { toast: null }
      );
      return;
    }
    const { clientId } = create.mutate(vars, {
      toast: {
        message: studyLoggedToast(vars.durationMins, vars.subjectName),
        offline: 'Study logged', // GR-Offline
        action: 'Undo',
        onAction: () => clear.mutate({ id: clientId, date: vars.date }, { toast: null }),
      },
    });
  }

  function clearLog() {
    const before = logs.data?.find((l) => l.id === draft.id);
    flow.close();
    if (!before) return;
    const day = dayOf(before.date);
    clear.mutate(
      { id: before.id, date: day },
      {
        toast: {
          message: 'Study log cleared',
          action: 'Undo',
          onAction: () => create.mutate(varsOf(draftOf(before)), { toast: null }),
        },
      }
    );
  }

  const logButton = (
    <Button variant="primary" size="lg" icon="plus" block onPress={openNew}>
      Log study
    </Button>
  );

  const sheets = (
    <>
      <StudySheet
        visible={flow.is('log')}
        draft={draft}
        onDraft={setDraft}
        subjects={subjectChips}
        modes={modeChips}
        onAddSubject={() => flow.swap('subject')}
        onAddMode={() => flow.swap('mode')}
        onTypeTime={() => flow.swap('minutes')}
        onChooseDay={() => flow.swap('day')}
        onSave={save}
        onClear={clearLog}
        onClose={flow.close}
        onClosed={flow.onClosed}
      />
      <DayPickerSheet
        visible={flow.is('day')}
        value={draft.date}
        onChoose={(date) => {
          setDraft((d) => ({ ...d, date }));
          flow.swap('log');
        }}
        onClose={() => flow.swap('log')}
        onClosed={flow.onClosed}
      />
      <MinutesSheet
        visible={flow.is('minutes')}
        value={draft.durationMins}
        onChoose={(durationMins) => {
          setDraft((d) => ({ ...d, durationMins }));
          flow.swap('log');
        }}
        onClose={() => flow.swap('log')}
        onClosed={flow.onClosed}
      />
      <AddItemSheet
        visible={flow.is('subject')}
        list="islamic-study-subjects"
        existing={subjects.data}
        onAdded={(t) => {
          setDraft((d) => ({ ...d, subjectId: t.id, subjectName: t.name }));
          flow.swap('log');
        }}
        onClose={() => flow.swap('log')}
        onClosed={flow.onClosed}
      />
      <AddItemSheet
        visible={flow.is('mode')}
        list="study-modes"
        existing={modes.data}
        onAdded={(t) => {
          setDraft((d) => ({ ...d, studyModeId: t.id, studyModeName: t.name }));
          flow.swap('log');
        }}
        onClose={() => flow.swap('log')}
        onClosed={flow.onClosed}
      />
    </>
  );

  if (loadError) {
    // Offline on a cold start (or a failed load): logging still works. Without the lists the
    // sheet offers only their + chips; a name that is already on a list resolves to it (409).
    return (
      <>
        <LoadError what="study" error={loadError} onRetry={() => retryLoad(loads)} />
        {logButton}
        {sheets}
      </>
    );
  }
  if (pending) return showSkeleton ? <SectionSkeleton stats button rows={4} /> : null;

  if (groups.length === 0) {
    return (
      <>
        <EmptyState icon="learn" title="No study logged yet">
          A class, a book, a lecture on the way to work. Log the time you spend learning your deen, in any amount.
        </EmptyState>
        {logButton}
        {sheets}
      </>
    );
  }

  return (
    <>
      <View style={styles.stats}>
        <StatCard value={formatTotal(stats.monthMins)} label={`Studied in ${monthName(monthOf(today()))}`} style={styles.flex} />
        <StatCard value={String(stats.subjectsThisYear)} label="Subjects this year" style={styles.flex} />
      </View>
      {logButton}
      {shown.map((g) => (
        <ListGroup key={g.day} title={g.title}>
          {g.items.map((l) => (
            <ListRow
              key={l.id}
              icon="learn"
              title={l.subject?.name ?? ''}
              subtitle={studySubtitle(l.studyMode?.name ?? '', l.durationMins)}
              chevron
              onPress={() => {
                setDraft(draftOf(l));
                flow.show('log');
              }}
            />
          ))}
        </ListGroup>
      ))}
      <MonthHistory months={months} next={next} onShowNext={showNext} />
      {sheets}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  stats: { flexDirection: 'row', gap: t.space[3] },
  flex: { flex: 1 },
}));
