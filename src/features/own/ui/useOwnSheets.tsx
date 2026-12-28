import { useRef, useState, type ReactNode } from 'react';
import type { OwnEntry, OwnItem, OwnList } from '@/api/own';
import type { DaySummary } from '@/api/tracking-summary';
import { useServerIds } from '@/features/growth/shared/useServerIds';
import type { ByHand } from '@/features/today/by-hand';
import { DayPickerSheet } from '@/features/shared/DayPickerSheet';
import { today, type Day } from '@/features/shared/dates';
import { useSheetFlow } from '@/features/shared/useSheetFlow';
import { useOfflineMutation } from '@/sync';
import { activeItems, activeLists, cleanName, draftOf, EMPTY, entriesOf, iconOf, NEW_ITEM, STARTING, type DueRow, type ItemDraft, type Starting } from '../logic';
import { changeItem, changeList, changeOwn, clearOwn, createItem, createList, logOwn, orderLists, orderOwnItems, removeList, removeOwnItem, type EntryValue, type ItemVars } from '../mutations';
import { useOwnEntries, useOwnLists } from '../queries';
import { DeleteSheet, draftOfList, draftOfStarting, ListSheet, StartSheet, type ListDraft } from './ListSheets';
import { LogSheet, logOf, newLog, type LogDraft } from './LogSheet';
import { ThingReminder, useThingReminder } from './ThingReminder';
import { ThingSheet } from './ThingSheet';
import { hhmm } from './TimeRow';

type SheetName = 'start' | 'list' | 'item' | 'log' | 'day' | 'delete';
const varsOf = (d: ItemDraft): ItemVars => ({ name: cleanName(d.name), kind: d.kind, word: (d.kind === 'COUNT' || d.kind === 'AMOUNT') && cleanName(d.word) ? cleanName(d.word) : null, pair: d.kind === 'AMOUNT' && d.pair, when: d.when, perDay: d.when ? d.perDay : 1 });
const usesOf = (list: OwnList | null) => (list?.items ?? []).reduce((n, i) => n + i.uses, 0);

/**
 * Everything lists of the person's own open over a screen: logging a thing,
 * making a list, and changing or deleting either. The same on Today, a past
 * day, My lists and every part of the app a list also stands in.
 */
export function useOwnSheets(day: Day, summary: Pick<DaySummary, 'own'> | undefined) {
  const flow = useSheetFlow<SheetName>();
  const resolve = useServerIds();
  const query = useOwnLists();
  const lists = query.data ?? [];

  const createListM = useOfflineMutation(createList);
  const changeListM = useOfflineMutation(changeList);
  const removeListM = useOfflineMutation(removeList);
  const orderListsM = useOfflineMutation(orderLists);
  const createItemM = useOfflineMutation(createItem);
  const changeItemM = useOfflineMutation(changeItem);
  const removeItemM = useOfflineMutation(removeOwnItem);
  const orderItemsM = useOfflineMutation(orderOwnItems);
  const logM = useOfflineMutation(logOwn);
  const changeM = useOfflineMutation(changeOwn);
  const clearM = useOfflineMutation(clearOwn);

  const [listId, setListId] = useState<string | null>(null);
  const [itemId, setItemId] = useState<string | null>(null);
  const list = lists.find((l) => listId !== null && resolve(l.id) === resolve(listId)) ?? null;
  const item = list?.items.find((i) => itemId !== null && resolve(i.id) === resolve(itemId)) ?? null;
  /** Kept while a sheet closes, so its words don't go before it does. */
  const [seen, setSeen] = useState<{ list: OwnList; item: OwnItem | null } | null>(null);
  const entries = useOwnEntries(flow.open === 'log' && item ? resolve(item.id) : null);

  const [log, setLog] = useState<LogDraft | null>(null);
  const [thing, setThing] = useState<ItemDraft>(NEW_ITEM);
  const [example, setExample] = useState(EMPTY.example);
  const [draft, setDraft] = useState<ListDraft>(() => draftOfStarting(EMPTY, day));
  const [begun, setBegun] = useState<Starting>(EMPTY);
  const [place, setPlace] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<'list' | 'thing'>('thing');
  const reminder = useThingReminder();

  /** What was saved last: a second press as its sheet closes saves nothing more. */
  const saved = useRef<object | null>(null);
  const again = (what: object) => {
    if (saved.current === what) return true;
    saved.current = what;
    return false;
  };

  const open = (sheet: SheetName) => (flow.open || flow.swapping ? flow.swap(sheet) : flow.show(sheet));
  const point = (l: OwnList, i: OwnItem | null) => {
    setListId(l.id);
    setItemId(i?.id ?? null);
    setSeen({ list: l, item: i });
  };

  // ── Logging ────────────────────────────────────────────────────────────────

  function add(l: OwnList, i: OwnItem, date: Day, value: EntryValue) {
    const at = { itemId: resolve(i.id), date };
    const { clientId } = logM.mutate(
      { ...value, ...at, listId: resolve(l.id), createdAt: new Date().toISOString() },
      { toast: { message: `${i.name} logged`, action: 'Undo', onAction: () => clearM.mutate({ id: clientId, ...at }, { toast: null }) } }
    );
  }

  function clear(i: OwnItem, l: OwnList, e: OwnEntry) {
    clearM.mutate({ id: resolve(e.id), itemId: resolve(i.id), date: e.date }, { toast: { message: `${i.name}: log cleared`, offline: 'Log cleared', action: 'Undo', onAction: () => add(l, i, e.date, e) } });
  }

  /** Opens it, to log it another way than now or to see it. */
  function openThing(l: OwnList, i: OwnItem) {
    point(l, i);
    setLog(newLog(i, day));
    open('log');
  }

  /** A press on the circle: done now. One that is all done opens, or is taken back when there was only one. */
  function toggle({ list: l, item: i, logged }: DueRow) {
    if (i.kind !== 'DONE') return openThing(l, i);
    if (logged.length >= i.perDay) {
      if (logged.length === 1) return clear(i, l, logged[0]!);
      return openThing(l, i);
    }
    add(l, i, day, { n: null, m: null, t: day === today() ? hhmm(new Date()) : null, notes: null });
  }

  /** What a hand on its piece of the day can do: so many times of it, now. One that asks for a number or words is logged in its sheet. */
  function byHand({ list: l, item: i, logged }: DueRow): ByHand | null {
    if (i.kind !== 'DONE') return null;
    const n = logged.length;
    const at = (id: string) => ({ id: resolve(id), itemId: resolve(i.id), date: day });
    const log = (value: EntryValue) => logM.mutate({ ...value, itemId: resolve(i.id), date: day, listId: resolve(l.id), createdAt: new Date().toISOString() }, { toast: null }).clientId;
    const of = Math.max(i.perDay, n);
    return {
      stops: Array.from({ length: of + 1 }, (_, k) => ({ part: Math.min(1, k / i.perDay), words: of > 1 ? `${k} of ${i.perDay}` : k ? 'Done' : 'Not done' })),
      at: n,
      to: (k) => {
        if (k >= n) {
          const made = Array.from({ length: k - n }, () => log({ n: null, m: null, t: day === today() ? hhmm(new Date()) : null, notes: null }));
          return () => made.forEach((id) => clearM.mutate(at(id), { toast: null }));
        }
        // The last ones it was logged go first
        const gone = [...logged].sort((a, b) => (a.t ?? '').localeCompare(b.t ?? '')).slice(k);
        gone.forEach((e) => clearM.mutate(at(e.id), { toast: null }));
        return () => gone.forEach((e) => log({ n: e.n, m: e.m, t: e.t, notes: e.notes }));
      },
    };
  }

  function saveLog(value: EntryValue) {
    if (!list || !item || !log || again(log)) return;
    flow.close();
    if (log.id === null) return add(list, item, log.date, value);
    changeM.mutate({ id: resolve(log.id), itemId: resolve(item.id), date: log.date, was: log.was, ...value }, { toast: { message: 'Changes saved' } });
  }

  // ── Lists ──────────────────────────────────────────────────────────────────

  function makeList(at: string | null = null) {
    setPlace(at);
    flow.show('start');
  }
  function choose(s: Starting) {
    setBegun(s);
    setDraft(draftOfStarting({ ...s, place: place ?? s.place }, today()));
    setListId(null);
    flow.swap('list');
  }
  function editList(l: OwnList) {
    point(l, null);
    setDraft(draftOfList(l, iconOf(l)));
    open('list');
  }

  function saveList() {
    if (again(draft)) return;
    const name = cleanName(draft.name);
    if (draft.id) {
      const id = resolve(draft.id);
      flow.close();
      if (list && (name !== list.name || draft.icon !== iconOf(list) || draft.place !== list.place)) changeListM.mutate({ id, name, icon: draft.icon, place: draft.place }, { toast: { message: 'Changes saved' } });
      return;
    }
    const createdAt = new Date().toISOString();
    const { clientId } = createListM.mutate({ name, icon: draft.icon, place: draft.place, createdAt }, { toast: null });
    const offered = draft.offered.filter((o) => o.on);
    for (const o of offered) createItemM.mutate({ listId: clientId, ...varsOf(o.item), createdAt }, { toast: null });
    // Straight on to the first thing in it, unless it came with some
    const made: OwnList = { id: clientId, name, icon: draft.icon, place: draft.place, archivedAt: null, createdAt, items: [] };
    if (offered.length) return flow.close();
    addItem(made, begun);
  }

  function putAwayList(l: OwnList, archived = true) {
    flow.close();
    const id = resolve(l.id);
    const at = new Date().toISOString();
    changeListM.mutate({ id, archived, at }, { toast: { message: archived ? `${l.name} is put away. Its days are kept` : `${l.name} is back`, offline: archived ? `${l.name} is put away` : `${l.name} is back`, keepUndo: true, action: 'Undo', onAction: () => changeListM.mutate({ id, archived: !archived, at }, { toast: null }) } });
  }

  function moveList(way: -1 | 1) {
    const all = activeLists(lists).map((l) => l.id);
    const at = all.findIndex((id) => id === list?.id);
    if (at < 0 || !all[at + way]) return;
    [all[at], all[at + way]] = [all[at + way]!, all[at]!];
    orderListsM.mutate({ ids: [...all, ...lists.filter((l) => l.archivedAt).map((l) => l.id)].map(resolve) }, { toast: null });
  }

  // ── Things ─────────────────────────────────────────────────────────────────

  /** `like`: what the list began as, for what the first thing in it probably is. */
  function addItem(l: OwnList, like: Starting | undefined = STARTING.find((s) => s.title === l.name)) {
    point(l, null);
    setThing({ ...NEW_ITEM, ...like?.next });
    setExample(like?.example ?? EMPTY.example);
    reminder.load(null);
    open('item');
  }
  function editItem(l: OwnList, i: OwnItem) {
    point(l, i);
    setThing(draftOf(i));
    reminder.load(resolve(i.id));
    open('item');
  }

  function saveItem(next = false) {
    if (!seen || again(thing)) return;
    const vars = varsOf(thing);
    if (thing.id === null) {
      const { clientId } = createItemM.mutate({ listId: resolve(seen.list.id), ...vars, createdAt: new Date().toISOString() }, { toast: { message: `${vars.name} is in ${seen.list.name}` } });
      reminder.save(clientId, vars);
      if (!next) return flow.close();
      setThing({ ...thing, name: '' });
      reminder.load(null);
      return;
    }
    flow.close();
    reminder.save(resolve(thing.id), vars);
    if (!item || JSON.stringify(vars) === JSON.stringify(varsOf(draftOf(item)))) return;
    changeItemM.mutate({ listId: resolve(seen.list.id), id: resolve(thing.id), ...vars }, { toast: { message: 'Changes saved' } });
  }

  function putAwayItem(l: OwnList, i: OwnItem, archived = true) {
    flow.close();
    const which = { listId: resolve(l.id), id: resolve(i.id), at: new Date().toISOString() };
    changeItemM.mutate({ ...which, archived }, { toast: { message: archived ? `${i.name} is put away. Its days are kept` : `${i.name} is back`, offline: archived ? `${i.name} is put away` : `${i.name} is back`, keepUndo: true, action: 'Undo', onAction: () => changeItemM.mutate({ ...which, archived: !archived }, { toast: null }) } });
  }

  function moveItem(way: -1 | 1) {
    if (!list || !item) return;
    const all = activeItems(list).map((i) => i.id);
    const at = all.indexOf(item.id);
    if (!all[at + way]) return;
    [all[at], all[at + way]] = [all[at + way]!, all[at]!];
    orderItemsM.mutate({ listId: resolve(list.id), ids: [...all, ...list.items.filter((i) => i.archivedAt).map((i) => i.id)].map(resolve) }, { toast: null });
  }

  function remove() {
    if (!seen) return;
    flow.close();
    if (deleting === 'list') {
      for (const i of seen.list.items) reminder.forget(resolve(i.id));
      removeListM.mutate({ id: resolve(seen.list.id), entries: true }, { toast: null });
    } else if (seen.item) {
      reminder.forget(resolve(seen.item.id));
      removeItemM.mutate({ listId: resolve(seen.list.id), id: resolve(seen.item.id), entries: true }, { toast: null });
    }
  }

  const shown = activeLists(lists);
  const listAt = shown.findIndex((l) => l.id === list?.id);
  const itemsHere = list ? activeItems(list) : [];
  const itemAt = itemsHere.findIndex((i) => i.id === item?.id);
  const taken = shown.some((l) => l.id !== list?.id && l.name.toLowerCase() === cleanName(draft.name).toLowerCase());
  // The day's own entries are there at once; the rest once they're read
  const lately = entries.data ?? (item ? [...entriesOf(summary, item.id)].reverse() : []);

  const sheets: ReactNode = (
    <>
      <StartSheet visible={flow.is('start')} place={place} onChoose={choose} onClose={flow.close} onClosed={flow.onClosed} />
      <ListSheet
        visible={flow.is('list')}
        draft={draft}
        onDraft={setDraft}
        savedName={list?.name ?? seen?.list.name ?? ''}
        taken={taken}
        away={draft.id && list ? list.items.filter((i) => i.archivedAt) : []}
        onBring={(i) => list && putAwayItem(list, i, false)}
        onSave={saveList}
        onPutAway={() => list && putAwayList(list)}
        onDelete={() => {
          setDeleting('list');
          if (list) setSeen({ list, item: null });
          flow.swap('delete');
        }}
        place={listAt < 0 ? undefined : { at: listAt + 1, of: shown.length }}
        onMove={moveList}
        onClose={flow.close}
        onClosed={flow.onClosed}
      />
      <ThingSheet
        visible={flow.is('item')}
        listName={seen?.list.name ?? ''}
        draft={thing}
        onDraft={setThing}
        savedName={seen?.item?.name ?? ''}
        uses={thing.id ? (item?.uses ?? 0) : 0}
        example={example}
        onSave={() => saveItem()}
        onSaveAndNext={() => saveItem(true)}
        onPutAway={() => list && item && putAwayItem(list, item)}
        onDelete={() => {
          setDeleting('thing');
          if (list) setSeen({ list, item });
          flow.swap('delete');
        }}
        place={itemAt < 0 ? undefined : { at: itemAt + 1, of: itemsHere.length }}
        onMove={moveItem}
        reminder={<ThingReminder draft={thing} reminder={reminder} />}
        onClose={flow.close}
        onClosed={flow.onClosed}
      />
      <LogSheet
        visible={flow.is('log')}
        list={list ?? seen?.list ?? null}
        item={item ?? seen?.item ?? null}
        draft={log ?? { id: null, date: day, was: day, n: '', m: '', count: 1, t: '', notes: '' }}
        onDraft={setLog}
        entries={lately}
        onSave={saveLog}
        onClear={() => {
          const e = lately.find((x) => x.id === log?.id);
          flow.close();
          if (list && item && e) clear(item, list, e);
        }}
        onChooseDay={() => flow.swap('day')}
        onOpen={(e) => setLog(logOf(e))}
        onEdit={() => list && item && editItem(list, item)}
        onClose={flow.close}
        onClosed={flow.onClosed}
      />
      <DayPickerSheet
        visible={flow.is('day')}
        value={log?.date ?? day}
        onChoose={(date) => {
          setLog((d) => d && { ...d, date, ...(d.id === null && item?.kind === 'DONE' && date < today() ? { t: '' } : null) });
          flow.swap('log');
        }}
        onClose={() => flow.swap('log')}
        onClosed={flow.onClosed}
      />
      <DeleteSheet
        visible={flow.is('delete')}
        name={(deleting === 'list' ? seen?.list.name : seen?.item?.name) ?? ''}
        uses={deleting === 'list' ? usesOf(seen?.list ?? null) : (seen?.item?.uses ?? 0)}
        what={deleting}
        onPutAway={() => (deleting === 'list' ? list && putAwayList(list) : list && item && putAwayItem(list, item))}
        onDelete={remove}
        onClose={flow.close}
        onClosed={flow.onClosed}
      />
    </>
  );

  return { query, lists, day, summary, toggle, byHand, openThing, addItem, makeList, editList, bringBack: (l: OwnList) => putAwayList(l, false), sheets };
}

export type OwnSheets = ReturnType<typeof useOwnSheets>;
