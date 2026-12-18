import type { QueryKey } from '@tanstack/react-query';
import { healthKeys, studyKeys } from '@/api/growth';
import { itemPath, listKeys, listsApi, type CustomItem, type ListName } from '@/api/lists';
import { charityKeys, dhikrKeys, fastingKeys, prayerKeys } from '@/api/worship';
import { defineOfflineMutation, type OptimisticUpdate } from '@/sync';
import { onArray } from '@/features/growth/shared/logMutations';
import { archiveWhenInUse } from '@/features/growth/shared/mutations';
import { sameName } from './logic';

/**
 * Settings › Your lists: add, rename, remove, archive and bring back an item
 * of one of the person's lists. Each write updates this page's copy (archived
 * included) and the log screens' choices at once, and invalidates both (they
 * share the `['customization', list]` prefix).
 */

interface ListVars {
  list: ListName;
}

/** Both caches of a list: this page's (`all`) and the pickers' (`picker`, archived left out). */
function bothLists<V extends ListVars>(all: (list: CustomItem[], v: V, clientId: string) => CustomItem[], picker: (list: CustomItem[], v: V, clientId: string) => CustomItem[]): OptimisticUpdate<V>[] {
  return [
    { queryKey: (v) => listKeys.all(v.list), update: (old, v, ctx) => onArray<CustomItem>(old, (l) => all(l, v, ctx.clientId)) },
    { queryKey: (v) => listKeys.picker(v.list), update: (old, v, ctx) => onArray<CustomItem>(old, (l) => picker(l, v, ctx.clientId)) },
  ];
}

const invalidateList = (v: ListVars) => [listKeys.picker(v.list)];

// ── Add ────────────────────────────────────────────────────────────────────────

export interface AddItemVars extends ListVars {
  name: string;
  /** Other prayers only: whether logging it asks how many rakahs. */
  requiresRakahCount?: boolean;
}

function newRow(v: AddItemVars, id: string): CustomItem {
  return {
    id,
    name: v.name,
    isDefault: false,
    archivedAt: null,
    usageCount: 0,
    ...(v.list === 'other-prayer-types' ? { requiresRakahCount: !!v.requiresRakahCount } : {}),
    ...(v.list === 'dhikr-types' ? { arabicText: null } : {}),
  };
}

/** Adds the new item, dropping a copy the server already sent back (an answer that was lost). */
const placeNew = (list: CustomItem[], v: AddItemVars, id: string) => [...list.filter((i) => i.id !== id && !(sameName(i.name, v.name) && !i.archivedAt)), newRow(v, id)];

export const addItem = defineOfflineMutation<AddItemVars, CustomItem>({
  key: 'lists.add',
  request: (v, ctx) => ({
    method: 'POST',
    path: itemPath(v.list),
    body: v.list === 'other-prayer-types' ? { name: v.name, requiresRakahCount: !!v.requiresRakahCount } : { name: v.name },
    clientId: ctx.clientId,
  }),
  optimistic: bothLists<AddItemVars>(placeNew, placeNew),
  invalidate: invalidateList,
  // 409: the name is taken (added on another device, or archived since). One they archived comes back;
  // one on the list is used as it is.
  onConflict: async (error, { vars }) => {
    if (error.status !== 409) return null;
    const found = (await listsApi.read(vars.list, true)).find((i) => sameName(i.name, vars.name));
    if (!found) return null;
    if (found.archivedAt) return { method: 'POST', path: `${itemPath(vars.list, found.id)}/unarchive` };
    return { resolved: true, data: found };
  },
});

// ── Rename ─────────────────────────────────────────────────────────────────────

export interface RenameItemVars extends ListVars {
  id: string;
  name: string;
  requiresRakahCount?: boolean;
}

const renamed = (list: CustomItem[], v: RenameItemVars) =>
  list.map((i) => (i.id === v.id ? { ...i, name: v.name, ...(v.requiresRakahCount !== undefined ? { requiresRakahCount: v.requiresRakahCount } : {}) } : i));

/**
 * The logs that show each list's items by name: each log carries the item it
 * points to, so a rename must refetch them (`['prayers']` covers the daily
 * prayers' locations and the other prayers; `['tracking']` the day summaries).
 */
const LOG_KEYS: Record<ListName, QueryKey> = {
  'prayer-locations': prayerKeys.all,
  'other-prayer-types': prayerKeys.all,
  'dhikr-types': dhikrKeys.all,
  'fasting-types': fastingKeys.all,
  'charity-types': charityKeys.all,
  'islamic-study-subjects': studyKeys.all,
  'study-modes': studyKeys.all,
  'fitness-activities': healthKeys.all,
  'nutrition-foods': healthKeys.all,
  'fitrah-practices': healthKeys.all,
};

/** The caches to refetch once a rename is sent: the list itself, its logs and the day summaries. */
export const renameRefreshes = (list: ListName): QueryKey[] => [listKeys.picker(list), LOG_KEYS[list], ['tracking']];

/** Logs point to the item by id, so old logs show the new name (note 106). */
export const renameItem = defineOfflineMutation<RenameItemVars, CustomItem>({
  key: 'lists.rename',
  request: (v) => ({
    method: 'PUT',
    path: itemPath(v.list, v.id),
    body: { name: v.name, ...(v.list === 'other-prayer-types' && v.requiresRakahCount !== undefined ? { requiresRakahCount: v.requiresRakahCount } : {}) },
  }),
  optimistic: bothLists<RenameItemVars>(renamed, renamed),
  // The logs on screen show the item's name: refetch them, the tabs stay mounted under Settings
  invalidate: (v) => renameRefreshes(v.list),
});

// ── Remove, archive, bring back ────────────────────────────────────────────────

export interface ItemIdVars extends ListVars {
  id: string;
}

const without = (list: CustomItem[], v: ItemIdVars) => list.filter((i) => i.id !== v.id);

/** One no log uses (LS-Item-edit's Remove). If a log uses it after all (409), it is archived instead. */
export const removeItem = defineOfflineMutation<ItemIdVars>({
  key: 'lists.remove',
  request: (v) => ({ method: 'DELETE', path: itemPath(v.list, v.id) }),
  optimistic: bothLists<ItemIdVars>(without, without),
  invalidate: invalidateList,
  onConflict: (error, { vars }) => archiveWhenInUse({ method: 'POST', path: `${itemPath(vars.list, vars.id)}/archive` })(error),
});

export interface ArchiveItemVars extends ItemIdVars {
  at: string;
}

/** One in use: out of the choices, kept on its logs (PROPOSED: the product's archive, not delete). */
export const archiveItem = defineOfflineMutation<ArchiveItemVars, CustomItem>({
  key: 'lists.archive',
  request: (v) => ({ method: 'POST', path: `${itemPath(v.list, v.id)}/archive` }),
  optimistic: bothLists<ArchiveItemVars>((l, v) => l.map((i) => (i.id === v.id ? { ...i, archivedAt: v.at } : i)), without),
  invalidate: invalidateList,
});

export interface UnarchiveItemVars extends ListVars {
  /** The item as this page has it, to put back among the choices. */
  item: CustomItem;
}

/** Bring it back: among the choices again. */
export const unarchiveItem = defineOfflineMutation<UnarchiveItemVars, CustomItem>({
  key: 'lists.unarchive',
  request: (v) => ({ method: 'POST', path: `${itemPath(v.list, v.item.id)}/unarchive` }),
  optimistic: bothLists<UnarchiveItemVars>(
    (l, v) => l.map((i) => (i.id === v.item.id ? { ...i, archivedAt: null } : i)),
    (l, v) => [...l.filter((i) => i.id !== v.item.id), { ...v.item, archivedAt: null }]
  ),
  invalidate: (v) => [listKeys.picker(v.list)],
});
