import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useQueries } from '@tanstack/react-query';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { StatCard } from '@/components/ui/StatCard';
import { Text } from '@/components/ui/Text';
import { charityKeys, fastingKeys, readAll, worshipApi, type CharityLog, type FastingLog } from '@/api/worship';
import { isReachable, useOfflineMutation } from '@/sync';
import { makeStyles } from '@/theme';
import { haptics } from '@/utils/haptics';
import { actLogOf, FAST_COPY, GIVING_COPY, groupActs, showingCaption, type ActLog } from '../acts';
import { canLogOn, dayWithToday, monthName, monthOf, monthRange, oldestLogDay, oldestMonth, shiftMonth, shownMonths, today, yearToDate } from '@/features/shared/dates';
import { charityMutations, fastingMutations, type ActKind, type ActVars } from '../mutations';
import { useActCount, useActTypes, useFastingDay } from '../queries';
import { pickerTypes } from '../salah';
import { ActSheet, emptyActDraft, type ActDraft } from './ActSheet';
import { AddTypeSheet } from './AddTypeSheet';
import { DayPickerSheet } from '@/features/shared/DayPickerSheet';
import { PrivateLine } from '@/features/shared/FormParts';
import { LoadError } from '@/features/shared/LoadError';
import { retryLoad, useSectionLoad } from '@/features/shared/sectionLoad';
import { SectionSkeleton } from '@/features/shared/SectionSkeleton';
import { useDelayed } from '@/features/shared/useDelayed';
import { useSheetFlow } from '@/features/shared/useSheetFlow';

type Sheets = 'log' | 'day' | 'add';

const COPY = { fasting: FAST_COPY, charity: GIVING_COPY } as const;
const LIST = { fasting: 'fasting-types', charity: 'charity-types' } as const;

export interface ActsSectionProps {
  kind: ActKind;
  /** Open the log sheet straight away (Today's Fast tile opens this same sheet). */
  startLogging?: boolean;
  onStarted?: () => void;
}

/**
 * Worship › Fasts and Worship › Giving (08-fasts-and-giving): cumulative counts
 * only (no streaks, no missed days), the log button, and the logs by week and month.
 */
export function ActsSection({ kind, startLogging, onStarted }: ActsSectionProps) {
  const styles = useStyles();
  const copy = COPY[kind];
  const mutations = kind === 'fasting' ? fastingMutations : charityMutations;
  const keys = kind === 'fasting' ? fastingKeys : charityKeys;
  const read = kind === 'fasting' ? worshipApi.fastingLogs : worshipApi.charityLogs;
  const flow = useSheetFlow<Sheets>();
  const now = today();

  const types = useActTypes(kind);
  const year = yearToDate();
  const yearCount = useActCount(kind, year.startDate, year.endDate);
  const pastYear = useActCount(kind, oldestLogDay(), now);

  const [monthCount, setMonthCount] = useState(1);
  const months = shownMonths(monthCount);
  const ranges = useQueries({
    queries: months.map((m) => {
      const r = monthRange(m);
      return { queryKey: keys.range(r.startDate, r.endDate), queryFn: () => readAll<FastingLog | CharityLog>(read, r) };
    }),
  });
  const current = ranges[0];
  const rawLogs = useMemo(() => ranges.flatMap((q) => (q.data as (FastingLog | CharityLog)[] | undefined) ?? []), [ranges]);
  const logs = useMemo(() => rawLogs.map((l) => actLogOf(l, types.data)), [rawLogs, types.data]);
  const groups = useMemo(() => groupActs(logs), [logs]);

  const [draft, setDraft] = useState<ActDraft>(() => emptyActDraft(now));
  const editingLog = draft.id ? logs.find((l) => l.id === draft.id) : undefined;
  const shownTypes = pickerTypes(types.data, editingLog ? { id: editingLog.typeId, name: editingLog.typeName, isDefault: false } : undefined);

  // FC-Fast-same-day: the fasts already logged on the chosen day
  const sameDayQuery = useFastingDay(draft.date, kind === 'fasting' && flow.is('log') && !draft.id);
  const sameDay = kind === 'fasting' && !draft.id ? sameDayQuery.data?.map((l) => actLogOf(l, types.data))[0] : undefined;

  const create = useOfflineMutation(mutations.create);
  const update = useOfflineMutation(mutations.update);
  const clear = useOfflineMutation(mutations.clear);

  const loads = [current, types];
  const { pending, error: loadError } = useSectionLoad(loads);
  const showSkeleton = useDelayed(pending);

  function openNew() {
    const first = pickerTypes(types.data)[0];
    setDraft(emptyActDraft(today(), first));
    flow.show('log');
  }

  // Opened from elsewhere (Today's Fast tile): once the types are in, or known not to come (offline)
  const typesSettled = !!types.data || types.isError || types.fetchStatus === 'paused';
  useEffect(() => {
    if (startLogging && typesSettled) {
      openNew();
      onStarted?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startLogging, typesSettled]);

  function openEdit(l: ActLog) {
    setDraft({ id: l.id, prevDate: l.date, typeId: l.typeId, typeName: l.typeName, date: l.date, notes: l.notes ?? '', anotherOnSameDay: false });
    flow.show('log');
  }

  function save() {
    if (!draft.typeId) return;
    flow.close();
    haptics.light();
    const vars: ActVars = { date: draft.date, typeId: draft.typeId, typeName: draft.typeName, notes: draft.notes.trim() || null };
    if (draft.id) {
      const before = logs.find((l) => l.id === draft.id);
      const id = draft.id;
      const prevDate = draft.prevDate ?? draft.date;
      update.mutate(
        { ...vars, id, prevDate },
        before
          ? {
              toast: {
                // PROPOSED: the design shows no toast after an edit; Undo puts the log back as it was
                message: 'Changes saved',
                action: 'Undo',
                onAction: () =>
                  update.mutate(
                    { id, date: before.date, prevDate: vars.date, typeId: before.typeId, typeName: before.typeName, notes: before.notes ?? null },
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
        message: isReachable() ? copy.loggedToast(vars.typeName, vars.date) : copy.loggedToastOffline(vars.typeName),
        action: 'Undo',
        onAction: () => clear.mutate({ id: clientId, date: vars.date }, { toast: null }),
      },
    });
  }

  function clearLog() {
    const before = logs.find((l) => l.id === draft.id);
    flow.close();
    if (!before) return;
    clear.mutate(
      { id: before.id, date: before.date },
      {
        // More than a year back the API refuses to log it again, so Undo would lose it: no Undo,
        // and the sheet said so before the clear (review-m3b note 2)
        toast: !canLogOn(before.date)
          ? { message: copy.clearedToast }
          : {
              message: copy.clearedToast,
              action: 'Undo',
              onAction: () =>
                create.mutate({ date: before.date, typeId: before.typeId, typeName: before.typeName, notes: before.notes ?? null }, { toast: null }),
            },
      }
    );
  }

  const prev = shiftMonth(months[months.length - 1], -1);
  const canShowMore = prev >= oldestMonth();
  const loadingMore = ranges.length > 1 && ranges[ranges.length - 1].isPending;
  const thisMonth = (current?.data as unknown[] | undefined)?.length ?? 0;
  const empty = !pending && logs.length === 0 && pastYear.data === 0;

  const logButton = (
    <Button variant="primary" size="lg" icon="plus" block onPress={openNew}>
      {copy.logButton}
    </Button>
  );

  const sheets = (
    <>
      <ActSheet
        visible={flow.is('log')}
        copy={copy}
        draft={draft}
        onDraft={setDraft}
        types={shownTypes}
        sameDay={sameDay}
        onOpenSameDay={openEdit}
        onAddType={() => flow.swap('add')}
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
          setDraft((d) => ({ ...d, date, anotherOnSameDay: false }));
          flow.swap('log');
        }}
        onClose={() => flow.swap('log')}
        onClosed={flow.onClosed}
      />
      <AddTypeSheet
        visible={flow.is('add')}
        list={LIST[kind]}
        existing={types.data}
        onAdded={(t) => {
          setDraft((d) => ({ ...d, typeId: t.id, typeName: t.name }));
          flow.swap('log');
        }}
        onClose={() => flow.swap('log')}
        onClosed={flow.onClosed}
      />
    </>
  );

  if (loadError) {
    // Offline on a cold start (or a failed load): it still logs, with the types kept on
    // the device or one added here (flows/00 "Offline: logging still works")
    return (
      <>
        <LoadError what="fasts and giving" error={loadError} onRetry={() => retryLoad([...loads, yearCount, pastYear])} />
        {logButton}
        {sheets}
      </>
    );
  }
  if (pending) return showSkeleton ? <SectionSkeleton stats button rows={4} /> : null;

  if (empty) {
    return (
      <>
        <EmptyState icon={copy.icon} title={copy.emptyTitle}>
          {copy.emptyBody}
        </EmptyState>
        {logButton}
        {sheets}
      </>
    );
  }

  const month = monthOf(now);
  return (
    <>
      <View style={styles.stats}>
        <StatCard value={String(thisMonth)} label={copy.monthStat(month)} style={styles.flex} />
        <StatCard value={String(Math.max(yearCount.data ?? 0, thisMonth))} label={copy.yearStat} style={styles.flex} />
      </View>
      {logButton}
      {kind === 'charity' ? (
        <PrivateLine align="top">Only you can see this. There’s no amount to enter. What you gave stays between you and Allah.</PrivateLine>
      ) : null}
      {groups.map((g) => (
        <ListGroup key={g.title} title={g.title}>
          {g.items.map((l) => (
            <ListRow key={l.id} icon={copy.icon} title={l.typeName} subtitle={dayWithToday(l.date)} chevron onPress={() => openEdit(l)} />
          ))}
        </ListGroup>
      ))}
      {canShowMore || months.length > 1 ? (
        <View style={styles.history}>
          {canShowMore ? (
            <Button variant="secondary" size="lg" block loading={loadingMore} onPress={() => setMonthCount((c) => c + 1)}>
              {`Show ${monthName(prev)}`}
            </Button>
          ) : null}
          {months.length > 1 ? (
            <Text variant="caption" color="inkMuted" align="center">
              {showingCaption(months)}
            </Text>
          ) : null}
        </View>
      ) : null}
      {sheets}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  stats: { flexDirection: 'row', gap: t.space[3] },
  flex: { flex: 1 },
  history: { gap: t.space[6] },
}));
