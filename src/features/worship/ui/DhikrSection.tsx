import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Text } from '@/components/ui/Text';
import type { DhikrLog, DhikrType } from '@/api/worship';
import { useServerIds } from '@/features/growth/shared/useServerIds';
import { LOCAL_ID_PREFIX, useOfflineMutation } from '@/sync';
import { makeStyles } from '@/theme';
import { today, type Day } from '@/features/shared/dates';
import { chipTypes, countText, DEFAULT_GOAL, MAX_DHIKR_COUNT, readGoals, readUnsavedCount, saveLabel, writeGoals, writeUnsavedCount } from '../dhikr';
import { clearDhikr, logDhikr, updateDhikr, type DhikrVars } from '../mutations';
import { useDhikrDay, useDhikrTypes } from '../queries';
import { AddTypeSheet } from './AddTypeSheet';
import { DayPickerSheet } from '@/features/shared/DayPickerSheet';
import { DhikrCountSheet, type DhikrCountDraft } from './DhikrCountSheet';
import { countHaptic, DhikrCounter } from './DhikrCounter';
import { DhikrGoalChips, DhikrGoalSheet } from './DhikrGoal';
import { TypeChips } from '@/features/shared/FormParts';
import { LoadError } from '@/features/shared/LoadError';
import { retryLoad, useSectionLoad } from '@/features/shared/sectionLoad';
import { SectionSkeleton } from '@/features/shared/SectionSkeleton';
import { useDelayed } from '@/features/shared/useDelayed';
import { useSheetFlow } from '@/features/shared/useSheetFlow';

type Sheets = 'count' | 'day' | 'add' | 'goal';

/** "100 Istighfar logged" (DK-Saved). */
export function dhikrToast(count: number, name: string): string {
  return `${countText(count)} ${name} logged`;
}

/** Oldest first, so the newest save lands at the bottom of "Today" (DK-Saved). The API sends newest first. */
function inSavedOrder(logs: DhikrLog[]): DhikrLog[] {
  return [...logs].reverse();
}

/**
 * Worship › Dhikr (07-dhikr): a counter that saves as a log, and today's counts.
 * A count left unsaved is kept on the device if the app closes.
 */
export function DhikrSection() {
  const styles = useStyles();
  const flow = useSheetFlow<Sheets>();
  const day: Day = today();
  const types = useDhikrTypes();
  const logs = useDhikrDay(day);

  const [unsaved] = useState(readUnsavedCount);
  const [count, setCount] = useState(unsaved.count);
  const [typeId, setTypeId] = useState<string | null>(unsaved.typeId);
  const [draft, setDraft] = useState<DhikrCountDraft | null>(null);
  // The name too: a dhikr just added has a local id until the server answers, then its own
  const [typeName, setTypeName] = useState<string | null>(unsaved.typeName);
  const resolve = useServerIds();

  const create = useOfflineMutation(logDhikr);
  const update = useOfflineMutation(updateDhikr);
  const clear = useOfflineMutation(clearDhikr);

  const chips = useMemo(() => chipTypes(types.data), [types.data]);
  // The id kept with the count, as the server knows it once a dhikr added offline has been sent
  const keptId = typeId ? resolve(typeId) : null;
  // The chosen dhikr: the one kept with the count (by id, else by name), else the first
  const chosen: DhikrType | undefined =
    chips.find((t) => t.id === keptId) ??
    (typeName ? chips.find((t) => t.name === typeName) : undefined) ??
    // A count kept on a dhikr added offline that isn't in the list yet (its create is still on the
    // device): it stays on that dhikr, and a save goes once the dhikr has been sent (review-m3b note 3).
    // Only while its id is still local: an archived or deleted dhikr falls back to the first chip, so the count isn't lost.
    (keptId?.startsWith(LOCAL_ID_PREFIX) && typeName && count > 0 && types.data && !types.data.some((t) => t.id === keptId) ? ({ id: keptId, name: typeName } as DhikrType) : undefined) ??
    chips[0];

  // Each dhikr keeps the number it was last counted to
  const [goals, setGoals] = useState(readGoals);
  const kept = Object.keys(goals).find((id) => id === chosen?.id || resolve(id) === chosen?.id);
  const goal = kept ? goals[kept]! : DEFAULT_GOAL;

  useEffect(() => {
    writeUnsavedCount({ typeId: chosen?.id ?? typeId, typeName: chosen?.name ?? typeName, count });
  }, [chosen?.id, chosen?.name, typeId, typeName, count]);

  const loads = [types, logs];
  const { error: loadError } = useSectionLoad(loads);
  // Only the chips wait: today's counts fill in below the counter when they come
  const pending = types.data === undefined && types.isPending && !loadError;
  const showSkeleton = useDelayed(pending);

  function onCount() {
    countHaptic(Math.min(count + 1, MAX_DHIKR_COUNT), goal);
    // From what stands, not from what is drawn: two quick taps can land before a slow phone has drawn the first
    setCount((n) => Math.min(n + 1, MAX_DHIKR_COUNT));
  }

  /** What is counted already stays counted: only the circle changes. */
  function countTo(n: number) {
    if (!chosen) return;
    const next = { ...goals, [chosen.id]: n };
    if (kept && kept !== chosen.id) delete next[kept];
    setGoals(next);
    writeGoals(next);
  }

  function saveCounter() {
    if (!chosen || count <= 0) return;
    log({ date: day, dhikrTypeId: chosen.id, typeName: chosen.name, count });
    setCount(0);
  }

  function log(vars: DhikrVars) {
    const { clientId } = create.mutate(vars, {
      toast: {
        message: dhikrToast(vars.count, vars.typeName),
        action: 'Undo',
        onAction: () => clear.mutate({ id: clientId, date: vars.date }, { toast: null }),
      },
    });
  }

  function openTyped() {
    if (!chosen) return;
    setDraft({ id: null, prevDate: null, typeId: chosen.id, typeName: chosen.name, text: '', date: day });
    flow.show('count');
  }

  function openEdit(l: DhikrLog) {
    const name = l.dhikrType?.name ?? types.data?.find((t) => t.id === l.dhikrTypeId)?.name ?? 'Dhikr';
    const date = l.date.slice(0, 10);
    setDraft({ id: l.id, prevDate: date, typeId: l.dhikrTypeId, typeName: name, text: String(l.count), date });
    flow.show('count');
  }

  function saveTyped(n: number) {
    if (!draft) return;
    flow.close();
    const vars: DhikrVars = { date: draft.date, dhikrTypeId: draft.typeId, typeName: draft.typeName, count: n };
    if (!draft.id) {
      log(vars);
      return;
    }
    const before = logs.data?.find((l) => l.id === draft.id);
    const id = draft.id;
    const prevDate = draft.prevDate ?? draft.date;
    update.mutate(
      { ...vars, id, prevDate },
      before
        ? {
            toast: {
              // PROPOSED: the design shows no toast after an edit; Undo puts the count back
              message: 'Changes saved',
              keepUndo: true, // an edit keeps its Undo offline (PROPOSED)
              action: 'Undo',
              onAction: () =>
                update.mutate({ ...vars, id, date: prevDate, prevDate: vars.date, count: before.count }, { toast: null }),
            },
          }
        : { toast: null }
    );
  }

  function clearLog() {
    if (!draft?.id) return;
    const before = logs.data?.find((l) => l.id === draft.id);
    const d = draft;
    flow.close();
    clear.mutate(
      { id: d.id!, date: d.prevDate ?? d.date },
      {
        toast: {
          // PROPOSED: the design shows no toast for a cleared count; Undo is required for every deletion
          message: `${d.typeName} cleared`,
          action: 'Undo',
          onAction: () =>
            create.mutate(
              { date: d.prevDate ?? d.date, dhikrTypeId: d.typeId, typeName: d.typeName, count: before?.count ?? Number(d.text) },
              { toast: null }
            ),
        },
      }
    );
  }

  // Offline on a cold start (or a failed load) the counter still counts and saves, with the
  // dhikr kept on the device (flows/00 "Offline: logging still works"): the Notice goes above it
  if (pending) return showSkeleton ? <SectionSkeleton rows={3} /> : null;

  const today_ = inSavedOrder(logs.data ?? []);

  return (
    <>
      {loadError ? <LoadError what="dhikr" error={loadError} onRetry={() => retryLoad(loads)} /> : null}
      <TypeChips
        heading="Which dhikr"
        hideHeading
        types={chips}
        value={chosen?.id ?? null}
        onChange={(t) => {
          setTypeId(t.id);
          setTypeName(t.name);
        }}
        addLabel="Add"
        onAdd={() => flow.show('add')}
      />
      {chosen ? (
        <>
          <DhikrCounter count={count} goal={goal} name={chosen.name} arabicText={chosen.arabicText} onCount={onCount} />
          <DhikrGoalChips goal={goal} onGoal={countTo} onOther={() => flow.show('goal')} />
        </>
      ) : null}
      <View style={styles.tools}>
        {count > 0 ? (
          <Button variant="quiet" size="sm" onPress={() => setCount(0)}>
            Start again
          </Button>
        ) : null}
        <Button variant="quiet" size="sm" disabled={!chosen} onPress={openTyped}>
          Type a number
        </Button>
      </View>
      {/* The same room either way, so the button comes without moving anything */}
      <View style={styles.save}>
        {chosen && count > 0 ? (
          <Button variant="primary" size="lg" block onPress={saveCounter}>
            {saveLabel(count, chosen.name)}
          </Button>
        ) : (
          <Text variant="caption" color="inkMuted" align="center">
            Counting by hand or on a tasbih? Type the number instead.
          </Text>
        )}
      </View>
      {today_.length > 0 ? (
        <ListGroup title="Today">
          {today_.map((l) => (
            <ListRow
              key={l.id}
              icon="dhikr"
              title={l.dhikrType?.name ?? types.data?.find((t) => t.id === l.dhikrTypeId)?.name ?? 'Dhikr'}
              value={countText(l.count)}
              chevron
              onPress={() => openEdit(l)}
            />
          ))}
        </ListGroup>
      ) : null}
      {draft ? (
        <>
          <DhikrCountSheet
            visible={flow.is('count')}
            draft={draft}
            onDraft={setDraft}
            onChooseDay={() => flow.swap('day')}
            onSave={saveTyped}
            onClear={clearLog}
            onClose={flow.close}
            onClosed={flow.onClosed}
          />
          <DayPickerSheet
            visible={flow.is('day')}
            value={draft.date}
            onChoose={(date) => {
              setDraft((d) => (d ? { ...d, date } : d));
              flow.swap('count');
            }}
            onClose={() => flow.swap('count')}
            onClosed={flow.onClosed}
          />
        </>
      ) : null}
      <DhikrGoalSheet
        visible={flow.is('goal')}
        goal={goal}
        onGoal={(n) => {
          countTo(n);
          flow.close();
        }}
        onClose={flow.close}
        onClosed={flow.onClosed}
      />
      <AddTypeSheet
        visible={flow.is('add')}
        list="dhikr-types"
        existing={types.data}
        onAdded={(t) => {
          setTypeId(t.id);
          setTypeName(t.name);
          flow.close();
        }}
        onClose={flow.close}
        onClosed={flow.onClosed}
      />
    </>
  );
}

const useStyles = makeStyles((t) => ({
  // Tucked up under the circle (margin -space-2 in DK-Counter)
  tools: { flexDirection: 'row', justifyContent: 'center', gap: t.space[2], marginTop: -t.space[2] },
  // As tall as the large button that takes the hint's place
  save: { minHeight: 52, justifyContent: 'center' },
}));
