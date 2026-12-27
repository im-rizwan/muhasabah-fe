import type { QueryKey } from '@tanstack/react-query';
import { ownKeys, type OwnEntry, type OwnItem, type OwnKind, type OwnList } from '@/api/own';
import { write } from '@/api/endpoint';
import { rhythmKeys } from '@/api/rhythm';
import { trackingSummaryKeys, type DaySummary } from '@/api/tracking-summary';
import type { When } from '@/features/routine/logic';
import type { Day } from '@/features/shared/dates';
import { defineOfflineMutation } from '@/sync';

const onLists = (change: (lists: OwnList[]) => OwnList[]) => (old: unknown) => (old === undefined ? undefined : change(old as OwnList[]));
const onList = (id: string, change: (list: OwnList) => OwnList) => onLists((lists) => lists.map((l) => (l.id === id ? change(l) : l)));
const onItem = (id: string, change: (item: OwnItem) => OwnItem) => onLists((lists) => lists.map((l) => (l.items.some((i) => i.id === id) ? { ...l, items: l.items.map((i) => (i.id === id ? change(i) : i)) } : l)));
const lists = (): QueryKey[] => [ownKeys.lists];
/** A name or a word is on every day it was logged, so what shows them is read again. */
const everywhere = (): QueryKey[] => [ownKeys.lists, ownKeys.allEntries, trackingSummaryKeys.all, rhythmKeys.firstDay];

// ── Lists ────────────────────────────────────────────────────────────────────

export const createList = defineOfflineMutation<{ name: string; icon: string; place: string | null; createdAt: string }, OwnList>({
  key: 'own.list.create',
  request: ({ name, icon, place }, ctx) => ({ ...write('POST /own/lists', { body: { name, icon, ...(place ? { place } : null) } }), clientId: ctx.clientId }),
  optimistic: [{ queryKey: () => ownKeys.lists, update: (old, v, ctx) => onLists((all) => [...all.filter((l) => l.id !== ctx.clientId), { id: ctx.clientId, ...v, archivedAt: null, items: [] }])(old ?? []) }],
  invalidate: lists,
});

export const changeList = defineOfflineMutation<{ id: string; name?: string; icon?: string; place?: string | null; archived?: boolean; at?: string }, OwnList>({
  key: 'own.list.change',
  request: ({ id, at: _at, ...body }) => write('PUT /own/lists/{id}', { path: { id }, body }),
  optimistic: [
    {
      queryKey: () => ownKeys.lists,
      update: (old, { id, archived, at, ...said }) => onList(id, (l) => ({ ...l, ...said, ...(archived === undefined ? null : { archivedAt: archived ? (l.archivedAt ?? at ?? l.createdAt) : null }) }))(old),
    },
  ],
  invalidate: everywhere,
});

/** `entries`: everything logged in it goes too. */
export const removeList = defineOfflineMutation<{ id: string; entries: boolean }>({
  key: 'own.list.remove',
  request: ({ id, entries }) => write('DELETE /own/lists/{id}', { path: { id }, body: { entries } }),
  optimistic: [{ queryKey: () => ownKeys.lists, update: (old, v) => onLists((all) => all.filter((l) => l.id !== v.id))(old) }],
  invalidate: everywhere,
});

export const orderLists = defineOfflineMutation<{ ids: string[] }, OwnList[]>({
  key: 'own.list.order',
  request: (body) => write('PUT /own/order', { body }),
  optimistic: [{ queryKey: () => ownKeys.lists, update: (old, v) => onLists((all) => [...all].sort((a, b) => v.ids.indexOf(a.id) - v.ids.indexOf(b.id)))(old) }],
  invalidate: lists,
});

// ── What is in them ──────────────────────────────────────────────────────────

export interface ItemVars {
  name: string;
  kind: OwnKind;
  word: string | null;
  pair: boolean;
  when: When | null;
  perDay: number;
}
<<<<<<< HEAD
const plainWhen = ({ days, every, month }: When) => ({ days: [...days], ...(every ? { every } : null), ...(month ? { month: { of: month.of, on: [...month.on], ...(month.not ? { not: [...month.not] } : null) } } : null) });
=======
const plainWhen = ({ days, every, month }: When) => ({ days: [...days], ...(every ? { every } : null), ...(month ? { month: { of: month.of, on: [...month.on] } } : null) });
>>>>>>> feat/own-lists

export const createItem = defineOfflineMutation<ItemVars & { listId: string; createdAt: string }, OwnItem>({
  key: 'own.item.create',
  request: ({ listId, name, kind, word, pair, when, perDay }, ctx) => ({
    ...write('POST /own/lists/{id}/items', { path: { id: listId }, body: { name, kind, ...(word ? { word } : null), ...(pair ? { pair } : null), ...(when ? { when: plainWhen(when), perDay } : null) } }),
    clientId: ctx.clientId,
  }),
  optimistic: [
    {
      queryKey: () => ownKeys.lists,
      update: (old, { listId, ...v }, ctx) => onList(listId, (l) => ({ ...l, items: [...l.items.filter((i) => i.id !== ctx.clientId), { id: ctx.clientId, ...v, when: v.when && plainWhen(v.when), archivedAt: null, uses: 0, last: null }] }))(old),
    },
  ],
  invalidate: lists,
});

export const changeItem = defineOfflineMutation<{ listId: string; id: string; archived?: boolean; at?: string } & Partial<ItemVars>, OwnItem>({
  key: 'own.item.change',
  request: ({ listId, id, at: _at, when, ...body }) => write('PUT /own/lists/{id}/items/{itemId}', { path: { id: listId, itemId: id }, body: { ...body, ...(when === undefined ? null : { when: when && plainWhen(when) }) } }),
  optimistic: [
    {
      queryKey: () => ownKeys.lists,
      update: (old, { listId: _list, id, archived, at, when, ...said }) =>
        onItem(id, (i) => ({ ...i, ...said, ...(when === undefined ? null : { when: when && plainWhen(when) }), ...(archived === undefined ? null : { archivedAt: archived ? (i.archivedAt ?? at ?? i.createdAt) : null }) }))(old),
    },
  ],
  invalidate: everywhere,
});

export const removeOwnItem = defineOfflineMutation<{ listId: string; id: string; entries: boolean }>({
  key: 'own.item.remove',
  request: ({ listId, id, entries }) => write('DELETE /own/lists/{id}/items/{itemId}', { path: { id: listId, itemId: id }, body: { entries } }),
  optimistic: [{ queryKey: () => ownKeys.lists, update: (old, v) => onList(v.listId, (l) => ({ ...l, items: l.items.filter((i) => i.id !== v.id) }))(old) }],
  invalidate: everywhere,
});

export const orderOwnItems = defineOfflineMutation<{ listId: string; ids: string[] }, OwnList>({
  key: 'own.item.order',
  request: ({ listId, ids }) => write('PUT /own/lists/{id}/order', { path: { id: listId }, body: { ids } }),
  optimistic: [{ queryKey: () => ownKeys.lists, update: (old, v) => onList(v.listId, (l) => ({ ...l, items: [...l.items].sort((a, b) => v.ids.indexOf(a.id) - v.ids.indexOf(b.id)) }))(old) }],
  invalidate: lists,
});

// ── What is logged ───────────────────────────────────────────────────────────

export interface EntryValue {
  n: number | null;
  m: number | null;
  t: string | null;
  notes: string | null;
}
const said = (v: EntryValue) => Object.fromEntries(Object.entries({ n: v.n, m: v.m, t: v.t, notes: v.notes }).filter(([, x]) => x !== null)) as { n?: number; m?: number; t?: string; notes?: string };

const onDay = (change: (own: OwnEntry[]) => OwnEntry[]) => (old: unknown) => (old === undefined ? undefined : { ...(old as DaySummary), own: change((old as DaySummary).own ?? []) });
const onEntries = (change: (own: OwnEntry[]) => OwnEntry[]) => (old: unknown) => (old === undefined ? undefined : change(old as OwnEntry[]));
const byDay = (a: OwnEntry, b: OwnEntry) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.createdAt < b.createdAt ? 1 : -1);
const newest = (a: OwnEntry | null, b: OwnEntry) => (a && byDay(a, b) < 0 ? a : b);
const logged = (v: { itemId: string; date: Day }): QueryKey[] => [ownKeys.lists, ownKeys.entries(v.itemId), trackingSummaryKeys.day(v.date), trackingSummaryKeys.all, rhythmKeys.firstDay];

export const logOwn = defineOfflineMutation<EntryValue & { listId: string; itemId: string; date: Day; createdAt: string }, OwnEntry>({
  key: 'own.entry.log',
  request: ({ itemId, date, ...v }, ctx) => ({ ...write('POST /own/entries', { body: { itemId, date, ...said(v) } }), clientId: ctx.clientId }),
  optimistic: [
    { queryKey: (v) => trackingSummaryKeys.day(v.date), update: (old, v, ctx) => onDay((own) => [...own.filter((e) => e.id !== ctx.clientId), { id: ctx.clientId, ...v }])(old) },
    { queryKey: (v) => ownKeys.entries(v.itemId), update: (old, v, ctx) => onEntries((own) => [...own.filter((e) => e.id !== ctx.clientId), { id: ctx.clientId, ...v }].sort(byDay))(old) },
    { queryKey: () => ownKeys.lists, update: (old, v, ctx) => onItem(v.itemId, (i) => ({ ...i, uses: i.uses + 1, last: newest(i.last, { id: ctx.clientId, ...v }) }))(old) },
  ],
  invalidate: logged,
});

export const changeOwn = defineOfflineMutation<EntryValue & { id: string; itemId: string; date: Day; was: Day }, OwnEntry>({
  key: 'own.entry.change',
  request: ({ id, date, n, m, t, notes }) => write('PUT /own/entries/{id}', { path: { id }, body: { date, n, m, t, notes } }),
  optimistic: [
    {
      queryKey: (v) => trackingSummaryKeys.day(v.was),
      update: (old, { id, date, was, n, m, t, notes }) => onDay((own) => (date === was ? own.map((e) => (e.id === id ? { ...e, n, m, t, notes } : e)) : own.filter((e) => e.id !== id)))(old),
    },
    { queryKey: (v) => ownKeys.entries(v.itemId), update: (old, { id, date, n, m, t, notes }) => onEntries((own) => own.map((e) => (e.id === id ? { ...e, date, n, m, t, notes } : e)).sort(byDay))(old) },
  ],
  invalidate: (v) => [...logged(v), trackingSummaryKeys.day(v.was)],
});

export const clearOwn = defineOfflineMutation<{ id: string; itemId: string; date: Day }>({
  key: 'own.entry.clear',
  request: ({ id }) => write('DELETE /own/entries/{id}', { path: { id } }),
  optimistic: [
    { queryKey: (v) => trackingSummaryKeys.day(v.date), update: (old, v) => onDay((own) => own.filter((e) => e.id !== v.id))(old) },
    { queryKey: (v) => ownKeys.entries(v.itemId), update: (old, v) => onEntries((own) => own.filter((e) => e.id !== v.id))(old) },
    { queryKey: () => ownKeys.lists, update: (old, v) => onItem(v.itemId, (i) => ({ ...i, uses: Math.max(0, i.uses - 1) }))(old) },
  ],
  invalidate: logged,
});
