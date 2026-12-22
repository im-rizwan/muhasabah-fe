import { useQueryClient } from '@tanstack/react-query';
import { listKeys, type CustomItem } from '@/api/lists';
import type { RoutineItem } from '@/api/routine';
import { sameName } from '@/features/lists/logic';
import { addItem } from '@/features/lists/mutations';
import type { Day } from '@/features/shared/dates';
import { useOfflineMutation, type ConfirmToast } from '@/sync';
import { cleanName, countsByName, createVars, periodGoal, type ItemDraft } from './draft';
import { createGoal, createItem } from './mutations';
import { LIST_OF } from './starters';

/** Saving what a draft asks for: the list item it counts by, the item itself, and the goal that goes with trying it for a while. */
export function useAddFromDraft() {
  const cache = useQueryClient();
  const addItemM = useOfflineMutation(addItem);
  const createItemM = useOfflineMutation(createItem);
  const createGoalM = useOfflineMutation(createGoal);

  /** The list item it stands for: one that counts by its own name joins the list first, or is found there. */
  function refIdOf(draft: ItemDraft): string | null {
    if (!countsByName(draft)) return draft.refId;
    const list = LIST_OF[draft.kind]!;
    const name = cleanName(draft.name);
    const there = cache.getQueryData<CustomItem[]>(listKeys.all(list))?.find((i) => !i.archivedAt && sameName(i.name, name));
    if (there) return there.id;
    return addItemM.mutate({ list, name, ...(list === 'other-prayer-types' ? { requiresRakahCount: draft.unit === 'RAKAHS' } : {}) }, { toast: null }).clientId;
  }

  /** `after`: how many were added just before it, so they keep their order. */
  function add(draft: ItemDraft, items: readonly RoutineItem[], day: Day, options: { after?: number; toast: ConfirmToast | null }) {
    const now = new Date().toISOString();
    const vars = createVars({ ...draft, refId: refIdOf(draft) }, items, day, now);
    const { clientId: itemId } = createItemM.mutate({ ...vars, sortOrder: vars.sortOrder + (options.after ?? 0) }, { toast: options.toast });
    const goal = periodGoal(draft, itemId, day, now);
    return { itemId, goalId: goal ? createGoalM.mutate(goal, { toast: null }).clientId : null };
  }

  return { add, refIdOf };
}
