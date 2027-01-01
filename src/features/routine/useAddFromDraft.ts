import { useQueryClient } from '@tanstack/react-query';
import { listKeys, type CustomItem } from '@/api/lists';
import type { RoutineItem } from '@/api/routine';
import { sameName } from '@/features/lists/logic';
import { addItem, removeItem } from '@/features/lists/mutations';
import { useReminderSettings } from '@/features/reminders/settings';
import { setHabitReminder } from '@/features/reminders/shared';
import type { Day } from '@/features/shared/dates';
import { useOfflineMutation, type ConfirmToast } from '@/sync';
import { cleanName, countsByName, createVars, periodGoal, type ItemDraft } from './draft';
import { createGoal, createItem } from './mutations';
import { LIST_OF } from './starters';

/** Saving what a draft asks for: the list item it counts by, the item itself, and the goal that goes with trying it for a while. */
export function useAddFromDraft() {
  const cache = useQueryClient();
  const userId = useReminderSettings((s) => s.userId);
  const addItemM = useOfflineMutation(addItem);
  const removeItemM = useOfflineMutation(removeItem);
  const createItemM = useOfflineMutation(createItem);
  const createGoalM = useOfflineMutation(createGoal);

  /**
   * The list item it stands for: one that counts by its own name joins the
   * list first, or is found there. `undo` takes one that joined off again.
   */
  function refOf(draft: ItemDraft): { refId: string | null; undo?: () => void } {
    if (!countsByName(draft)) return { refId: draft.refId };
    const list = LIST_OF[draft.kind]!;
    const name = cleanName(draft.name);
    const there = cache.getQueryData<CustomItem[]>(listKeys.all(list))?.find((i) => !i.archivedAt && sameName(i.name, name));
    if (there) return { refId: there.id };
    const id = addItemM.mutate({ list, name, ...(list === 'other-prayer-types' ? { requiresRakahCount: draft.unit === 'RAKAHS' } : {}) }, { toast: null }).clientId;
    return { refId: id, undo: () => void removeItemM.mutate({ list, id }, { toast: null }) };
  }

  /** `after`: how many were added just before it, so they keep their order. */
  function add(draft: ItemDraft, items: readonly RoutineItem[], day: Day, options: { after?: number; onlyIn?: string; toast: ConfirmToast | null }) {
    const now = new Date().toISOString();
    const { refId, undo: undoRef } = refOf(draft);
    const vars = createVars({ ...draft, refId }, items, day, now, options.onlyIn);
    const { clientId: itemId } = createItemM.mutate({ ...vars, sortOrder: vars.sortOrder + (options.after ?? 0) }, { toast: options.toast });
    // One that was only ticked, and never opened, is asked about with the others
    if (draft.remind && userId) setHabitReminder(userId, itemId, draft.remind);
    const goal = periodGoal(draft, itemId, day, now);
    return { itemId, goalId: goal ? createGoalM.mutate(goal, { toast: null }).clientId : null, undoRef };
  }

  return { add, refOf };
}
