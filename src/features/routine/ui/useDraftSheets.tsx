import { useQuery } from '@tanstack/react-query';
import { useMemo, useState, type ReactNode } from 'react';
import { growthApi, skillKeys } from '@/api/growth';
import { uuid } from '@/utils/uuid';
import { ChoiceSheet } from '@/features/growth/shared/ChoiceSheet';
import { useServerIds } from '@/features/growth/shared/useServerIds';
import { useList } from '@/features/lists/queries';
import { useReminderSettings } from '@/features/reminders/settings';
import { cleanName, draftOfStarter, remindOf, type ItemDraft } from '../draft';
import { anyWords, LIST_OF, NEW_REF, STARTERS } from '../starters';
import { ItemSheet, StepSheet, type ItemSheetProps, type StepDraft } from './ItemSheet';

type DraftSheet = 'item' | 'ref' | 'step';
/** The sheet flow it is part of (useSheetFlow): the screen's own sheets go in the same one. */
interface Flow {
  is: (sheet: DraftSheet) => boolean;
  swap: (sheet: DraftSheet) => void;
  close: () => void;
  onClosed: () => void;
}
const ANY = '';
const ITSELF = 'itself';

type Given = Pick<ItemSheetProps, 'savedName' | 'onSave'> & Partial<Omit<ItemSheetProps, 'visible' | 'draft' | 'onDraft' | 'refName' | 'onChooseRef' | 'onAddStep' | 'onEditStep'>>;

/**
 * Setting up one thing in the routine: its name, size, unit, days and time,
 * what it counts by itself, and the adhkar of a list. The same sheets on the
 * first page, in "Add to your routine" and when changing one later.
 */
export function useDraftSheets(flow: Flow, readLists: boolean) {
  const resolve = useServerIds();
  const quiet = useReminderSettings((s) => s.settings.quiet);
  const [draftState, setDraft] = useState<ItemDraft>(() => draftOfStarter(STARTERS[0]!));
  const draft = useMemo(
    () => ({ ...draftState, id: draftState.id && resolve(draftState.id), refId: draftState.refId && resolve(draftState.refId), remind: remindOf(draftState, quiet) }),
    [draftState, resolve, quiet]
  );
  const list = useList(LIST_OF[draft.kind] ?? 'dhikr-types', readLists);
  const dhikrTypes = useList('dhikr-types', readLists);
  const skills = useQuery({ queryKey: skillKeys.list, queryFn: () => growthApi.skills(true), enabled: readLists && draft.kind === 'SKILL' });
  const types = useMemo(() => (draft.kind === 'SKILL' ? (skills.data ?? []) : LIST_OF[draft.kind] ? (list.data ?? []) : []), [draft.kind, list.data, skills.data]);
  const nameOf = (id: string | null) => (id ? (types.find((t) => resolve(t.id) === id)?.name ?? null) : null);

  function chooseRef(value: string) {
    setDraft((d) => {
      if (value === ITSELF) return { ...d, refId: null, newRef: true, refChosen: true };
      const refId = value || null;
      const name = nameOf(refId);
      // One of their own takes the name of what was chosen, until it is given another
      const unnamed = !cleanName(d.name) || d.name === nameOf(d.refId && resolve(d.refId));
      return { ...d, refId, newRef: false, refChosen: true, name: d.id === null && unnamed && name ? name : d.name };
    });
    flow.swap('item');
  }

  // ── The list of adhkar ─────────────────────────────────────────────────────

  const [step, setStep] = useState<StepDraft>({ index: null, id: '', name: '', refId: null, count: 33 });
  const steps = draft.steps;
  const setSteps = (next: ItemDraft['steps']) => setDraft((d) => ({ ...d, steps: next }));

  function saveStep() {
    const row = { id: step.id, name: cleanName(step.name), count: step.count, refId: step.refId };
    setSteps(step.index === null ? [...steps, row] : steps.map((s, i) => (i === step.index ? row : s)));
    flow.swap('item');
  }

  function moveStep(way: -1 | 1) {
    if (step.index === null) return;
    const to = step.index + way;
    const next = [...steps];
    const [row] = next.splice(step.index, 1);
    next.splice(to, 0, row!);
    setSteps(next);
    setStep({ ...step, index: to });
  }

  const sheets = (given: Given): ReactNode => (
    <>
      <ItemSheet
        onClose={flow.close}
        onClosed={flow.onClosed}
        {...given}
        visible={flow.is('item')}
        draft={draft}
        onDraft={setDraft}
        refName={draft.newRef ? NEW_REF[draft.kind] ?? null : nameOf(draft.refId)}
        onChooseRef={() => flow.swap('ref')}
        onAddStep={() => {
          setStep({ index: null, id: uuid(), name: '', refId: null, count: 33 });
          flow.swap('step');
        }}
        onEditStep={(index) => {
          setStep({ index, ...steps[index]! });
          flow.swap('step');
        }}
      />
      <ChoiceSheet
        visible={flow.is('ref')}
        title="Counts by itself when you log"
        options={[
          { value: ANY, label: anyWords(draft) ?? 'Any' },
          ...(NEW_REF[draft.kind] ? [{ value: ITSELF, label: NEW_REF[draft.kind]! }] : []),
          ...types.filter((t) => !t.archivedAt || resolve(t.id) === draft.refId).map((t) => ({ value: resolve(t.id), label: t.name })),
        ]}
        value={draft.newRef ? ITSELF : (draft.refId ?? ANY)}
        onChoose={chooseRef}
        onClose={() => flow.swap('item')}
        onClosed={flow.onClosed}
      />
      <StepSheet
        visible={flow.is('step')}
        draft={step}
        onDraft={setStep}
        types={(dhikrTypes.data ?? []).filter((t) => !t.archivedAt || t.id === step.refId)}
        onSave={saveStep}
        onRemove={() => {
          setSteps(steps.filter((_, i) => i !== step.index));
          flow.swap('item');
        }}
        onMove={moveStep}
        canMove={{ up: (step.index ?? 0) > 0, down: step.index !== null && step.index < steps.length - 1 }}
        onClose={() => flow.swap('item')}
        onClosed={flow.onClosed}
      />
    </>
  );

  return { draft, setDraft, dhikrTypes, sheets };
}
