import { useMemo, useState, type ReactNode } from 'react';
import type { Goal, GoalKind, RoutineItem } from '@/api/routine';
import { useOfflineMutation } from '@/sync';
import { uuid } from '@/utils/uuid';
import { ChoiceSheet } from '@/features/growth/shared/ChoiceSheet';
import { useServerIds } from '@/features/growth/shared/useServerIds';
import { DayPickerSheet } from '@/features/shared/DayPickerSheet';
import { shiftDay, today, type Day } from '@/features/shared/dates';
import { useSheetFlow } from '@/features/shared/useSheetFlow';
import { latestSpan } from '../credit';
import { draftOfGoal, emptyGoal, endFor, goalVars, isCounted, latestEnd, settle, type GoalDraft } from '../goalDraft';
import { createGoal, endGoal, removeGoal, setGoalStep, updateGoal } from '../mutations';
import { useGoals, useRoutine } from '../queries';
import { GoalDetailSheet, GoalKindSheet, GoalSheet } from './GoalSheets';

type SheetName = 'kind' | 'goal' | 'item' | 'until' | 'detail';

/** Setting, changing and looking at goals, from any screen. `onAddToRoutine` opens the routine's own sheet. */
export function useGoalSheets({ onAddToRoutine }: { onAddToRoutine: () => void }) {
  const flow = useSheetFlow<SheetName>();
  const resolve = useServerIds();
  const goalsQuery = useGoals();
  const routine = useRoutine();
  const goals = useMemo(() => goalsQuery.data ?? [], [goalsQuery.data]);
  const items = useMemo(() => routine.data ?? [], [routine.data]);
  const now = today();

  const createM = useOfflineMutation(createGoal);
  const updateM = useOfflineMutation(updateGoal);
  const endM = useOfflineMutation(endGoal);
  const stepM = useOfflineMutation(setGoalStep);
  const removeM = useOfflineMutation(removeGoal);

  const itemOf = (id: string | null): RoutineItem | null => (id ? (items.find((i) => resolve(i.id) === resolve(id)) ?? null) : null);

  const [draft, setDraftState] = useState<GoalDraft>(() => emptyGoal('KEEP', now));
  const [openedId, setOpenedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const opened = openedId ? (goals.find((g) => resolve(g.id) === resolve(openedId)) ?? null) : null;
  const item = itemOf(draft.itemId);

  const setDraft = (d: GoalDraft) => {
    const endDate = d.until === 'date' ? d.endDate : endFor(d.until, d.startDate, null);
    setDraftState(settle({ ...d, endDate }, itemOf(d.itemId)));
  };

  const choices = (kind: GoalKind) => items.filter((i) => !i.archivedAt && (kind === 'KEEP' || isCounted(latestSpan(i).unit)));

  function add() {
    flow.show('kind');
  }

  function chooseKind(kind: GoalKind) {
    const only = choices(kind);
    const first = emptyGoal(kind, now);
    if (kind === 'STEPS') first.steps = [{ id: uuid(), title: '', doneOn: null }];
    setDraft({ ...first, itemId: kind !== 'STEPS' && only.length === 1 ? only[0]!.id : null });
    flow.swap('goal');
  }

  /** A goal about one thing already chosen ("Keep this up for a month"). */
  function addFor(target: RoutineItem) {
    setDraft({ ...emptyGoal('KEEP', now), itemId: target.id });
    flow.show('goal');
  }

  function open(goal: Goal) {
    setOpenedId(goal.id);
    flow.show('detail');
  }

  function save() {
    flow.close();
    const vars = goalVars({ ...draft, itemId: draft.itemId && resolve(draft.itemId) }, item, new Date().toISOString());
    if (draft.id && opened) {
      const id = resolve(draft.id);
      const before = draftOfGoal(opened);
      updateM.mutate(
        { id, kind: draft.kind, title: vars.title, target: vars.target, endDate: vars.endDate, steps: vars.steps },
        {
          toast: {
            message: 'Changes saved',
            keepUndo: true,
            action: 'Undo',
            onAction: () => updateM.mutate({ id, kind: before.kind, title: before.title, target: before.target, endDate: before.endDate, steps: before.steps }, { toast: null }),
          },
        }
      );
      return;
    }
    const { clientId } = createM.mutate(vars, { toast: { message: 'Goal set. Bismillah', offline: 'Goal set', action: 'Undo', onAction: () => removeM.mutate({ id: clientId }, { toast: null }) } });
  }

  function again() {
    if (!opened) return;
    const old = draftOfGoal(opened);
    const length = opened.endDate ? Math.round((Date.parse(opened.endDate) - Date.parse(opened.startDate)) / 86_400_000) : null;
    setDraft({
      ...old,
      id: null,
      ownTarget: old.kind !== 'KEEP' ? old.ownTarget : false,
      startDate: now,
      until: length === null ? 'none' : 'date',
      endDate: length === null ? null : shiftDay(now, length),
      steps: old.steps.map((s) => ({ ...s, id: uuid(), doneOn: null })),
    });
    flow.swap('goal');
  }

  function letGo() {
    if (!opened) return;
    flow.close();
    const id = resolve(opened.id);
    const was = opened.endedOn;
    endM.mutate(
      { id, endedOn: was ? null : now },
      {
        toast: {
          message: was ? `“${opened.title}” is yours again` : `“${opened.title}” let go. What you did is kept`,
          offline: was ? `“${opened.title}” is yours again` : `“${opened.title}” let go`,
          keepUndo: true,
          action: 'Undo',
          onAction: () => endM.mutate({ id, endedOn: was }, { toast: null }),
        },
      }
    );
  }

  function remove() {
    if (!opened) return;
    flow.close();
    const goal = opened;
    removeM.mutate(
      { id: resolve(goal.id) },
      {
        toast: {
          message: 'Goal deleted',
          action: 'Undo',
          onAction: () => {
            const { clientId } = createM.mutate(goalVars(draftOfGoal(goal), itemOf(goal.itemId), goal.createdAt), { toast: null });
            // One let go before comes back let go
            if (goal.endedOn) endM.mutate({ id: clientId, endedOn: goal.endedOn }, { toast: null });
          },
        },
      }
    );
  }

  const from: Day = draft.startDate > now ? draft.startDate : now;
  const sheets: ReactNode = (
    <>
      <GoalKindSheet visible={flow.is('kind')} onChoose={chooseKind} onClose={flow.close} onClosed={flow.onClosed} />
      <GoalSheet
        visible={flow.is('goal')}
        draft={draft}
        onDraft={setDraft}
        item={item}
        nothingToChoose={draft.id === null && choices(draft.kind).length === 0}
        onAddToRoutine={() => {
          setAdding(true);
          flow.close();
        }}
        onChooseItem={() => flow.swap('item')}
        onPickDay={() => flow.swap('until')}
        onSave={save}
        onClose={flow.close}
        onClosed={() => {
          // The routine's sheet opens once this one has gone
          if (adding) {
            setAdding(false);
            onAddToRoutine();
          } else flow.onClosed();
        }}
      />
      <ChoiceSheet
        visible={flow.is('item')}
        title="What it’s about"
        options={choices(draft.kind).map((i) => ({ value: resolve(i.id), label: i.name }))}
        value={draft.itemId ? resolve(draft.itemId) : ''}
        onChoose={(id) => {
          if (id) setDraft({ ...draft, itemId: id });
          flow.swap('goal');
        }}
        onClose={() => flow.swap('goal')}
        onClosed={flow.onClosed}
      />
      <DayPickerSheet
        visible={flow.is('until')}
        title="Last day"
        value={draft.endDate ?? shiftDay(from, 29)}
        min={from}
        max={latestEnd(draft.startDate)}
        shortcuts={[]}
        note="The goal counts this day too. It can be up to a year away."
        onChoose={(endDate) => {
          setDraft({ ...draft, until: 'date', endDate });
          flow.swap('goal');
        }}
        onClose={() => flow.swap('goal')}
        onClosed={flow.onClosed}
      />
      <GoalDetailSheet
        visible={flow.is('detail')}
        goal={opened}
        item={itemOf(opened?.itemId ?? null)}
        today={now}
        onStep={(stepId, done) => opened && stepM.mutate({ id: resolve(opened.id), stepId, doneOn: done ? now : null })}
        onEdit={() => {
          if (!opened) return;
          setDraftState(draftOfGoal(opened));
          flow.swap('goal');
        }}
        onAgain={again}
        onEnd={letGo}
        onRemove={remove}
        onClose={flow.close}
        onClosed={flow.onClosed}
      />
    </>
  );

  return { goals, known: goalsQuery.data !== undefined, query: goalsQuery, add, addFor, open, sheets };
}

export type GoalSheets = ReturnType<typeof useGoalSheets>;
