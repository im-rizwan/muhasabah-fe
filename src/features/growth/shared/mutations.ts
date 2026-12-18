import { growthListKeys, readGrowthList, type GrowthListName, type ListItem } from '@/api/growth';
import type { WriteRequest } from '@/api/endpoint';
import type { ApiError } from '@/api/errors';
import { defineOfflineMutation, type ConflictResolution } from '@/sync';
import { addGrowthListRequest, onArray, unarchiveGrowthListRequest } from './logMutations';

export interface AddListItemVars {
  list: GrowthListName;
  name: string;
}

export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** "  Black   seed " → "Black seed" */
export function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

/**
 * Adds an item to one of the person's lists from the + chip on a log sheet.
 * The new item shows in the chips at once, under its local id.
 */
export const addGrowthListItem = defineOfflineMutation<AddListItemVars, ListItem>({
  key: 'growth.list.add',
  request: (v, ctx) => ({ ...addGrowthListRequest(v.list, v.name), clientId: ctx.clientId }),
  optimistic: [
    {
      queryKey: (v) => growthListKeys.list(v.list),
      update: (old, v, ctx) =>
        onArray<ListItem>(old, (list) => {
          // A refetch may already hold the server's copy (an answer that was lost)
          const others = list.filter((t) => t.id !== ctx.clientId && !sameName(t.name, v.name));
          return [...others, { id: ctx.clientId, name: v.name, isDefault: false, archivedAt: null, usageCount: 0 }];
        }),
    },
  ],
  invalidate: (v) => [growthListKeys.list(v.list)],
  // 409: the name is taken. One of theirs they archived comes back (PLAN: archive, not delete);
  // one already in the list (added on another device) is used as it is.
  onConflict: async (error, { vars }) => {
    if (error.status !== 409) return null;
    const found = (await readGrowthList(vars.list, true)).find((t) => sameName(t.name, vars.name));
    if (!found) return null;
    if (found.archivedAt) return unarchiveGrowthListRequest(vars.list, found.id);
    return { resolved: true, data: found };
  },
});

/**
 * 409 ITEM_IN_USE to a remove: entries use the item after all (logged on
 * another device, or made here and not yet counted). An item in use is
 * archived, not deleted (PLAN), so it is archived instead: it leaves the list
 * either way, and its entries keep it. Already archived (canArchive false):
 * nothing more to do.
 */
export function archiveWhenInUse(archive: WriteRequest) {
  return (error: ApiError): ConflictResolution => {
    if (error.code !== 'ITEM_IN_USE') return null;
    if (error.details?.canArchive === false) return 'resolved';
    return archive;
  };
}
