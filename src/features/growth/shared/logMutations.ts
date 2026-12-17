import { hashKey, type QueryKey } from '@tanstack/react-query';
import { api } from '@/api/client';
import type { ApiError } from '@/api/errors';
import { growthListKeys, listPath, readGrowthList, summaryKey, type GrowthListName } from '@/api/growth';
import { queryClient } from '@/api/query-client';
import { defineOfflineMutation, type ConflictResolution, type OfflineMutationDefinition, type OutboxRequest } from '@/sync';
import type { Day } from './dates';

/** A cached list of logs, newest first (the "recent" queries hold plain arrays). */
export interface LogRow {
  id: string;
  date: string;
}

/** Applies a change to a cached array; leaves anything else (nothing cached yet) alone. */
export function onArray<T>(old: unknown, change: (list: T[]) => T[]): unknown {
  return Array.isArray(old) ? change(old as T[]) : old;
}

/** Newest day first; the order the API sends. Stable for rows on the same day. */
export function newestFirst<T extends LogRow>(rows: T[]): T[] {
  return rows
    .map((r, i) => [r, i] as const)
    .sort(([a, i], [b, j]) => (a.date.slice(0, 10) < b.date.slice(0, 10) ? 1 : a.date.slice(0, 10) > b.date.slice(0, 10) ? -1 : i - j))
    .map(([r]) => r);
}

/** Puts `row` in place of the one with its id (or first, when it's new). Idempotent. */
export function upsertRow<T extends LogRow>(list: T[], row: T): T[] {
  const at = list.findIndex((r) => r.id === row.id);
  const next = at < 0 ? [row, ...list] : list.map((r, i) => (i === at ? row : r));
  return newestFirst(next);
}

export function removeRow<T extends LogRow>(list: T[], id: string): T[] {
  const next = list.filter((r) => r.id !== id);
  return next.length === list.length ? list : next;
}

/** A note as the API takes it on a create: trimmed, or left out. */
export function noteForCreate(text: string | null | undefined): string | undefined {
  const t = text?.trim();
  return t ? t : undefined;
}

/** A note on an update: trimmed, or null to clear it. */
export function noteForUpdate(text: string | null | undefined): string | null {
  const t = text?.trim();
  return t ? t : null;
}

/** An item of the person's (a subject, an activity, a skill …) that a log uses. */
export interface ItemRef {
  id: string;
  /** POST here brings it back from the archive. */
  unarchivePath: string;
  /** The list it shows in, refreshed once it is back. */
  listKey: QueryKey;
  /** Its list, archived items included: to see whether it is archived. */
  read: () => Promise<{ id: string; archivedAt?: string | null }[]>;
}

/** An item of one of the person's Growth lists (study subjects and modes, activities, foods, fitrah practices). */
export function listItemRef(list: GrowthListName, id: string): ItemRef {
  return { id, unarchivePath: `${listPath(list, id)}/unarchive`, listKey: growthListKeys.list(list), read: () => readGrowthList(list, true) };
}

/**
 * 422 ITEM_ARCHIVED: the log uses an item the person archived (on another
 * device, after this log was made, or before an Undo brought the log back).
 * Logging with it says they still use it, so it comes back from the archive,
 * as adding its name again brings it back (addGrowthListItem), and the log
 * is sent again. The other items the log uses are checked too, since a
 * second refusal would drop the log. If an unarchive is refused (the item
 * is gone), the refusal drops the log with the calm toast; if it can't reach
 * the server, the log stays queued and this runs again.
 */
export async function unarchiveAndResend(error: ApiError, request: OutboxRequest, refs: ItemRef[]): Promise<ConflictResolution> {
  if (error.status !== 422 || error.code !== 'ITEM_ARCHIVED') return null;
  const named = refs.filter((r) => r.id === error.details?.id);
  if (!named.length) return null;
  const lists = new Map<string, Promise<{ id: string; archivedAt?: string | null }[]>>();
  const archived = [...named];
  for (const r of refs) {
    if (archived.some((a) => a.id === r.id)) continue;
    const key = hashKey(r.listKey);
    if (!lists.has(key)) lists.set(key, r.read());
    if ((await lists.get(key)!).find((i) => i.id === r.id)?.archivedAt) archived.push(r);
  }
  for (const r of archived) await api.post(r.unarchivePath as never);
  for (const key of new Set(archived.map((r) => hashKey(r.listKey)))) {
    void queryClient.invalidateQueries({ queryKey: archived.find((r) => hashKey(r.listKey) === key)!.listKey });
  }
  return { method: request.method, path: request.path, body: request.body };
}

export interface LogVarsBase {
  date: Day;
  notes: string | null;
}

export interface LogMutationsConfig<V extends LogVarsBase, Row extends LogRow> {
  /** Prefix of the stable keys: `${key}.create`, `.update`, `.clear`. Never rename once shipped. */
  key: string;
  /** e.g. /tracking/islamic-study */
  path: string;
  /** The cached list the rows live in. */
  listKey: QueryKey;
  /** Body of the POST, without date and notes. */
  createBody: (v: V) => Record<string, unknown>;
  /** Body of the PUT, without date and notes (send null to clear an optional field). */
  updateBody: (v: V) => Record<string, unknown>;
  /** The row shown before the server answers. */
  row: (v: V, id: string) => Row;
  /** More queries a write changes (totals). */
  alsoInvalidate?: QueryKey[];
  /** The person's items the log uses, brought back if archived (unarchiveAndResend). */
  items?: (v: V) => ItemRef[];
}

export type UpdateVars<V> = V & { id: string; prevDate: Day };
export interface ClearVars {
  id: string;
  date: Day;
}

export interface LogMutations<V, Row> {
  create: OfflineMutationDefinition<V, Row>;
  update: OfflineMutationDefinition<UpdateVars<V>, Row>;
  clear: OfflineMutationDefinition<ClearVars>;
}

/**
 * Create, edit and clear for one kind of log, all through the outbox, each
 * laid over the cached list straight away (replacing by id, so laying it twice
 * shows it once). Every write refreshes the list, its totals and Today's day
 * summary for the days it touched.
 */
export function defineLogMutations<V extends LogVarsBase, Row extends LogRow>(c: LogMutationsConfig<V, Row>): LogMutations<V, Row> {
  const invalidate = (...days: Day[]) => [c.listKey, ...(c.alsoInvalidate ?? []), ...[...new Set(days)].map(summaryKey)];

  const create = defineOfflineMutation<V, Row>({
    key: `${c.key}.create`,
    request: (v, ctx) => ({
      method: 'POST',
      path: c.path,
      body: { ...c.createBody(v), date: v.date, notes: noteForCreate(v.notes) },
      clientId: ctx.clientId,
    }),
    optimistic: [{ queryKey: () => c.listKey, update: (old, v, ctx) => onArray<Row>(old, (list) => upsertRow(list, c.row(v, ctx.clientId))) }],
    invalidate: (v) => invalidate(v.date),
    onConflict: (error, { request, vars }) => unarchiveAndResend(error, request, c.items?.(vars) ?? []),
  });

  const update = defineOfflineMutation<UpdateVars<V>, Row>({
    key: `${c.key}.update`,
    request: (v) => ({
      method: 'PUT',
      path: `${c.path}/${v.id}`,
      body: { ...c.updateBody(v), date: v.date, notes: noteForUpdate(v.notes) },
    }),
    optimistic: [{ queryKey: () => c.listKey, update: (old, v) => onArray<Row>(old, (list) => upsertRow(list, c.row(v, v.id))) }],
    invalidate: (v) => invalidate(v.date, v.prevDate),
    // Switched to an item archived elsewhere (keeping the one it has always saves)
    onConflict: (error, { request, vars }) => unarchiveAndResend(error, request, c.items?.(vars) ?? []),
  });

  const clear = defineOfflineMutation<ClearVars>({
    key: `${c.key}.clear`,
    request: (v) => ({ method: 'DELETE', path: `${c.path}/${v.id}` }),
    optimistic: [{ queryKey: () => c.listKey, update: (old, v) => onArray<Row>(old, (list) => removeRow(list, v.id)) }],
    invalidate: (v) => invalidate(v.date),
  });

  return { create, update, clear };
}
