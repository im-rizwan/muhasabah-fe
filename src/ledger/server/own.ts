import { z } from 'zod';
import type { OwnEntry as EntryAnswer, OwnItem, OwnList } from '@/api/schemas';
import type { Day } from '@/features/shared/dates';
import { present, put, without, type Ledger } from '../ledger';
import type { OwnEntry, OwnListRecord, OwnThing } from '../record';
import { MOST_BETWEEN } from '../falls';
import { gone, made, notFound, ok, Refusal, route, wrong, type Route } from './answers';
import * as is from './checks';
import type { Desk } from './desk';

/**
 * Lists of the person's own: a name, an icon, and anything they like in it,
 * kept the way they say (that it was done, how many, a measurement, a time, a
 * few words). Nothing in here is ever asked for, so nothing is ever missed: it
 * is a record. What someone wants to be held to belongs in the routine.
 *
 * A new name or word is right on old days too, since an entry only has the
 * item's id. What is kept of a thing is settled once something is logged,
 * because old entries couldn't be read another way. Putting something away
 * keeps its days; deleting it takes them along, and only when that is asked.
 */
export const MOST_LISTS = 30;
export const MOST_ITEMS = 40;
const MOST = 1_000_000;

const iso = (ms: number) => new Date(ms).toISOString();
const archivedAt = (thing: { archived?: number }) => (thing.archived === undefined ? null : iso(thing.archived));
export const inOrder = <T extends { order: number; at: number }>(things: readonly T[]): T[] => [...things].sort((a, b) => a.order - b.order || a.at - b.at);

export const ownRow = (date: Day, e: OwnEntry): EntryAnswer => ({ id: e.id, listId: e.list, itemId: e.item, date, createdAt: iso(e.at), n: e.n ?? null, m: e.m ?? null, t: e.t ?? null, notes: e.notes ?? null });

/** Of every item: how often it was logged, and the newest. */
function usesOf(ledger: Ledger) {
  const uses = new Map<string, { n: number; day: Day; entry: OwnEntry }>();
  for (const day of ledger.days.ids()) {
    for (const entry of ledger.days.get(day)?.own ?? []) {
      const held = uses.get(entry.item);
      const newer = !held || day > held.day || (day === held.day && entry.at >= held.entry.at);
      uses.set(entry.item, { n: (held?.n ?? 0) + 1, ...(newer ? { day, entry } : { day: held.day, entry: held.entry }) });
    }
  }
  return uses;
}
type Uses = ReturnType<typeof usesOf>;

const itemRow = (i: OwnThing, uses: Uses): OwnItem => {
  const use = uses.get(i.id);
  return {
    id: i.id, name: i.name, kind: i.kind, word: i.word ?? null, pair: !!i.pair, perDay: i.perDay ?? 1, archivedAt: archivedAt(i), createdAt: iso(i.at),
<<<<<<< HEAD
    when: i.when ? { days: [...i.when.days], ...(i.when.every ? { every: i.when.every } : null), ...(i.when.month ? { month: { ...i.when.month, on: [...i.when.month.on], ...(i.when.month.not ? { not: [...i.when.month.not] } : null) } } : null) } as OwnItem['when'] : null,
=======
    when: i.when ? { days: [...i.when.days], ...(i.when.every ? { every: i.when.every } : null), ...(i.when.month ? { month: { ...i.when.month, on: [...i.when.month.on] } } : null) } as OwnItem['when'] : null,
>>>>>>> feat/own-lists
    uses: use?.n ?? 0,
    last: use ? ownRow(use.day, use.entry) : null,
  };
};
const listRow = (l: OwnListRecord, uses: Uses): OwnList => ({ id: l.id, name: l.name, icon: l.icon, place: l.place ?? null, archivedAt: archivedAt(l), createdAt: iso(l.at), items: inOrder(present(l.items)).map((i) => itemRow(i, uses)) });

const kind = z.enum(['DONE', 'COUNT', 'AMOUNT', 'TIME', 'NOTE']);
const when = z
  .object({
    days: z.array(z.number().int().min(0).max(6)).transform((d) => [...new Set(d)].sort((a, b) => a - b)),
    every: z.object({ days: z.number().int().min(2).max(MOST_BETWEEN), from: is.day('from') }).optional(),
<<<<<<< HEAD
    month: z.object({ of: z.enum(['ISLAMIC', 'CALENDAR']), on: z.array(z.number().int().min(1).max(31)).min(1, 'Choose at least one date'), not: z.array(z.string().regex(/^\d{1,2}\/\d{1,2}$/)).max(20).optional() }).optional(),
=======
    month: z.object({ of: z.enum(['ISLAMIC', 'CALENDAR']), on: z.array(z.number().int().min(1).max(31)).min(1, 'Choose at least one date') }).optional(),
>>>>>>> feat/own-lists
  })
  .refine((w) => w.every || w.month || w.days.length, 'Choose at least one day');
const itemFields = { name: is.text(1, 80), kind, word: is.text(1, 24).optional(), pair: z.boolean().optional(), when: when.optional(), perDay: z.number().int().min(1).max(6).optional() };
const itemChanges = z.object({ ...itemFields, word: is.text(1, 24).nullable(), when: when.nullable(), archived: z.boolean() }).partial();
const icon = z.string().regex(/^[a-z-]{1,24}$/);
const place = z.string().regex(/^[a-z]{1,16}$/);
const number = z.number().finite().min(-MOST).max(MOST).transform((n) => Math.round(n * 1000) / 1000);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a time like 07:30');
const value = { n: number, m: number, t: time, notes: is.notes };
const ids = z.object({ ids: z.array(is.id).max(200) });
const withEntries = z.object({ entries: z.boolean().optional() }).default({});

/** What is kept has to be there, and nothing that means nothing for this kind of thing. */
function fitting(item: OwnThing, entry: OwnEntry): OwnEntry {
  let next = entry;
  if (item.kind !== 'COUNT' && item.kind !== 'AMOUNT') next = without(next, 'n') as OwnEntry;
  if (!item.pair) next = without(next, 'm') as OwnEntry;
  if (!next.notes?.trim()) next = without(next, 'notes') as OwnEntry;
  if (item.kind === 'COUNT' && !(Number.isInteger(next.n) && next.n! >= 1)) throw wrong('Say how many', 'OWN_COUNT_REQUIRED');
  if (item.kind === 'AMOUNT' && (next.n === undefined || (item.pair && next.m === undefined))) throw wrong(item.pair ? 'Both numbers are needed' : 'A number is needed', 'OWN_NUMBER_REQUIRED');
  if (item.kind === 'TIME' && next.t === undefined) throw wrong('A time is needed', 'OWN_TIME_REQUIRED');
  if (item.kind === 'NOTE' && !next.notes) throw wrong('Write a few words', 'OWN_WORDS_REQUIRED');
  return next;
}

export function ownRoutes(desk: Desk): Route[] {
  const { ledger } = desk;
  const listOf = (id: string): OwnListRecord => {
    const list = ledger.owns.get(id);
    if (!list) throw notFound('List');
    return list;
  };
  const itemOf = (list: OwnListRecord, id: string): OwnThing => {
    const item = present(list.items).find((i) => i.id === id);
    if (!item) throw notFound('Item');
    return item;
  };
  const homeOf = (id: string) => {
    const list = ledger.owns.values().find((l) => present(l.items).some((i) => i.id === id));
    if (!list) throw notFound('Item');
    return { list, item: itemOf(list, id) };
  };
  const all = () => {
    const uses = usesOf(ledger);
    return inOrder(ledger.owns.values()).map((l) => listRow(l, uses));
  };
  const one = (id: string) => listRow(listOf(id), usesOf(ledger));
  const setItem = (list: OwnListRecord, item: OwnThing) => {
    ledger.owns.set(list.id, { ...list, items: put(list.items, item) });
    return itemRow(itemOf(listOf(list.id), item.id), usesOf(ledger));
  };
  const nameFree = (name: string, except?: string) => {
    if (ledger.owns.values().some((l) => l.id !== except && l.archived === undefined && l.name.toLowerCase() === name.toLowerCase())) throw new Refusal(409, 'A list with this name already exists', 'OWN_LIST_EXISTS');
  };
  /** Deleting something that was logged: refused, unless its entries are to go too. */
  const clear = (items: readonly OwnThing[], asked: boolean) => {
    const going = new Set(items.map((i) => i.id));
    const entries = ledger.entries('own').filter(({ entry }) => going.has(entry.item));
    if (entries.length && !asked) throw new Refusal(409, 'Something was logged in it', 'ITEM_IN_USE', { usageCount: entries.length });
    for (const { entry } of entries) ledger.remove('own', entry.id, desk.now());
  };
  const itemPath = z.object({ id: is.id, itemId: is.id });

  return [
    route('GET /own/lists', {}, () => ok(all())),
    route('POST /own/lists', { body: z.object({ name: is.text(1, 40), icon, place: place.optional() }) }, ({ body, key }) => {
      const id = desk.newId(key);
      if (!ledger.owns.any(id)) {
        nameFree(body.name);
        if (ledger.owns.values().length >= MOST_LISTS) throw wrong(`There can be up to ${MOST_LISTS} lists`, 'OWN_LISTS_FULL');
        const now = desk.now();
        const order = Math.max(-1, ...ledger.owns.values().map((l) => l.order)) + 1;
        ledger.owns.set(id, { id, at: now, changed: now, name: body.name, icon: body.icon, ...(body.place ? { place: body.place } : null), order, orderAt: now, items: [] });
      }
      return made(one(id), 'List created successfully');
    }),
    route('PUT /own/lists/{id}', { path: is.withId, body: z.object({ name: is.text(1, 40), icon, place: place.nullable(), archived: z.boolean() }).partial() }, ({ path, body }) => {
      const list = listOf(path.id!);
      const now = desk.now();
      let next: OwnListRecord = { ...list, changed: now };
      if (body.name !== undefined) next.name = body.name;
      if (body.icon !== undefined) next.icon = body.icon;
      if (body.place === null) next = without(next, 'place') as OwnListRecord;
      else if (body.place !== undefined) next.place = body.place;
      if (body.archived === false) next = without(next, 'archived') as OwnListRecord;
      else if (body.archived && next.archived === undefined) next.archived = now;
      if (next.archived === undefined && (next.name !== list.name || list.archived !== undefined)) nameFree(next.name, list.id);
      ledger.owns.set(list.id, next);
      return ok(one(list.id));
    }),
    route('DELETE /own/lists/{id}', { path: is.withId, body: withEntries }, ({ path, body }) => {
      const list = listOf(path.id!);
      clear(list.items, !!body.entries);
      ledger.owns.drop(list.id, desk.now());
      return gone;
    }),
    route('PUT /own/order', { body: ids }, ({ body }) => {
      const now = desk.now();
      body.ids.forEach((id: string, order: number) => {
        const list = ledger.owns.get(id);
        if (list && list.order !== order) ledger.owns.set(id, { ...list, order, orderAt: Math.max(now, list.orderAt + 1) });
      });
      return ok(all());
    }),

    route('POST /own/lists/{id}/items', { path: is.withId, body: z.object(itemFields) }, ({ path, body, key }) => {
      const list = listOf(path.id!);
      const id = desk.newId(key);
      if (list.items.some((i) => i.id === id)) return made(itemRow(itemOf(list, id), usesOf(ledger)), 'Item created successfully');
      if (present(list.items).length >= MOST_ITEMS) throw wrong(`A list can hold up to ${MOST_ITEMS} things`, 'OWN_LIST_FULL');
      const now = desk.now();
      const order = Math.max(-1, ...list.items.map((i) => i.order)) + 1;
      return made(setItem(list, settled({ id, at: now, changed: now, order, ...body } as OwnThing)), 'Item created successfully');
    }),
    route('PUT /own/lists/{id}/items/{itemId}', { path: itemPath, body: itemChanges }, ({ path, body }) => {
      const list = listOf(path.id!);
      const item = itemOf(list, path.itemId!);
      const now = desk.now();
      const { archived, ...said } = body as { archived?: boolean } & Record<string, unknown>;
      let next = { ...item, changed: now } as OwnThing;
      for (const [k, v] of Object.entries(said)) next = (v === null ? without(next, k as keyof OwnThing) : { ...next, [k]: v }) as OwnThing;
      if (archived === false) next = without(next, 'archived') as OwnThing;
      else if (archived && next.archived === undefined) next.archived = now;
      next = settled(next);
      if ((next.kind !== item.kind || !!next.pair !== !!item.pair) && ledger.entries('own').some(({ entry }) => entry.item === item.id)) throw new Refusal(409, 'What is kept of it can’t change once something is logged', 'OWN_KIND_SETTLED');
      return ok(setItem(list, next));
    }),
    route('DELETE /own/lists/{id}/items/{itemId}', { path: itemPath, body: withEntries }, ({ path, body }) => {
      const list = listOf(path.id!);
      const item = itemOf(list, path.itemId!);
      clear([item], !!body.entries);
      const now = desk.now();
      ledger.owns.set(list.id, { ...list, items: put(list.items, { ...item, changed: now, dropped: now }) });
      return gone;
    }),
    route('PUT /own/lists/{id}/order', { path: is.withId, body: ids }, ({ path, body }) => {
      const list = listOf(path.id!);
      const now = desk.now();
      const items = list.items.map((i) => {
        const order = body.ids.indexOf(i.id);
        return order < 0 || order === i.order ? i : { ...i, order, changed: Math.max(now, i.changed + 1) };
      });
      ledger.owns.set(list.id, { ...list, items });
      return ok(one(list.id));
    }),

    route('GET /own/items/{itemId}/entries', { path: z.object({ itemId: is.id }) }, ({ path }) => {
      homeOf(path.itemId!);
      return ok(ledger.entries('own').filter(({ entry }) => entry.item === path.itemId).map(({ day, entry }) => ownRow(day, entry)));
    }),
    route('POST /own/entries', { body: z.object({ ...value, itemId: is.id, date: is.loggedDay }).partial({ n: true, m: true, t: true, notes: true }) }, ({ body: { itemId, date, ...said }, key }) => {
      const id = desk.newId(key);
      const already = key ? ledger.find('own', id) : null;
      if (already) return made(ownRow(already.day, already.entry), 'Logged');
      const { list, item } = homeOf(itemId);
      const now = desk.now();
      const entry = fitting(item, { id, at: now, changed: now, list: list.id, item: item.id, ...said });
      ledger.write('own', date, entry);
      return made(ownRow(date, entry), 'Logged');
    }),
    route('PUT /own/entries/{id}', { path: is.withId, body: z.object({ date: is.loggedDay, n: number.nullable(), m: number.nullable(), t: time.nullable(), notes: is.notes.nullable() }).partial() }, ({ path, body: { date, ...said } }) => {
      const found = ledger.find('own', path.id!);
      if (!found) throw notFound('Entry');
      const { item } = homeOf(found.entry.item);
      let next: OwnEntry = { ...found.entry, changed: desk.now() };
      for (const [k, v] of Object.entries(said)) if (v !== undefined) next = (v === null ? without(next, k as keyof OwnEntry) : { ...next, [k]: v }) as OwnEntry;
      next = fitting(item, next);
      ledger.write('own', date ?? found.day, next);
      return ok(ownRow(date ?? found.day, next));
    }),
    route('DELETE /own/entries/{id}', { path: is.withId }, ({ path }) => {
      if (!ledger.find('own', path.id!)) throw notFound('Entry');
      ledger.remove('own', path.id!, desk.now());
      return gone;
    }),
  ];
}

/** Makes an item agree with itself: only a number has a word, only a measurement has two, and one of the three says when. */
function settled(item: OwnThing): OwnThing {
  let next = item;
  if (next.kind !== 'COUNT' && next.kind !== 'AMOUNT') next = without(next, 'word') as OwnThing;
  if (next.kind !== 'AMOUNT' || !next.pair) next = without(next, 'pair') as OwnThing;
  if (!next.when || next.perDay === 1) next = without(next, 'perDay') as OwnThing;
  if (next.when) {
    const { days, every, month } = next.when;
    const always = [0, 1, 2, 3, 4, 5, 6];
    next = { ...next, when: every ? { days: always, every } : month ? { days: always, month } : { days } };
  }
  return next;
}
