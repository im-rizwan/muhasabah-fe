import type { QueryKey } from '@tanstack/react-query';
import { summaryKey } from '@/api/growth';
import { defineOfflineMutation, type OfflineMutationDefinition } from '@/sync';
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
  });

  const clear = defineOfflineMutation<ClearVars>({
    key: `${c.key}.clear`,
    request: (v) => ({ method: 'DELETE', path: `${c.path}/${v.id}` }),
    optimistic: [{ queryKey: () => c.listKey, update: (old, v) => onArray<Row>(old, (list) => removeRow(list, v.id)) }],
    invalidate: (v) => invalidate(v.date),
  });

  return { create, update, clear };
}
