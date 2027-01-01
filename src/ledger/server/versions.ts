import { z } from 'zod';
import { versionKind } from '@/api/schemas';
import { addDays } from '@/features/rhythm/dates';
import { today, type Day } from '@/features/shared/dates';
import { UNITS_OF } from '@/features/routine/logic';
import { dayOf, isOpen, saidOn } from '../calendar';
import { plainText } from '../merge';
import { present, put } from '../ledger';
import type { CalendarRecord, ExcusedRow, PlanSize, SwitchRow, VersionItem, VersionRecord } from '../record';
import { made, notFound, ok, Refusal, route, wrong, type Route } from './answers';
import * as is from './checks';
import type { Desk } from './desk';
import { steady } from './steady';
import { planFields, settled } from './plans';

/** The routines beside the main one (kept as versions, see record.ts), when each is on, and the excused days. */

const MAX_VERSIONS = 20;
/** Far more than a life of Ramadans and journeys; it only keeps a mistake from growing. */
const MAX_ROWS = 1000;
const MOST_DAYS = 366;
/** The last day that is written down for one with no end: as long as an app before this one lets any be. */
const openFrom = (start: Day) => ({ end: addDays(start, MOST_DAYS - 1), open: addDays(start, MOST_DAYS - 1) });
/** Later than any day, for one with no end. */
const lastOf = (s: SwitchRow): Day => (isOpen(s) ? '9999-12-31' : s.end);

/** An empty list isn't kept when two devices' records become one. */
const calendar = (desk: Desk): CalendarRecord => ({ switches: [], excused: [], ...desk.ledger.calendar.get('me') });
const setSwitches = (desk: Desk, switches: SwitchRow[]) => desk.ledger.calendar.set('me', { ...calendar(desk), switches });
const begin = (desk: Desk, from: Day) => desk.ledger.calendar.set('me', { ...calendar(desk), beside: put(calendar(desk).beside ?? [], { id: from, at: desk.now(), changed: desk.now(), from }) });
/**
 * Someone had a routine take the main one's place before this version of the
 * app. From today the main one is always on, and the other is on beside it.
 * The days before stay as they were counted, and so does what is done today.
 */
export function bringSideBySide(desk: Desk): void {
  const record = desk.ledger.calendar.get('me');
  if (present(record?.beside ?? []).length || !present(record?.switches ?? []).length) return;
  steady(desk, () => begin(desk, today(new Date(desk.now()))))(null);
}
/** When a row is changed: later than it was, whatever the clock says. */
const nowFor = (desk: Desk, row: { changed: number }) => Math.max(desk.now(), row.changed + 1);

export function versionIn(desk: Desk, id: string): VersionRecord {
  const found = desk.ledger.versions.get(id);
  if (!found) throw notFound('Version');
  return found;
}
/** The routines a habit is in and the main one isn't, the one made first before the others. */
export const homesOf = (desk: Desk, habit: string): VersionRecord[] => desk.ledger.versions.values().filter((v) => v.items.some((i) => i.id === habit && i.only && i.dropped === undefined)).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));

/** Changes what a version says of a habit from a day on; null: the habit is as usual again. The days before keep what it said then. */
export function setVersionItem(desk: Desk, version: VersionRecord, item: VersionItem | null, from: Day, id = item!.id): void {
  const { ledger } = desk;
  const was = version.items.find((i) => i.id === id);
  if (!item && !was) return;
  const until = addDays(from, -1);
  const said = saidOn(was, until);
  const before = (was?.before ?? []).filter((b) => b.until < until);
  // Also when it isn't on as far as this device knows: another may have turned it on
  if (until >= addDays(dayOf(version.at), -1) && plainText({ said }) !== plainText({ said: item?.plan })) before.push({ until, ...(said === undefined ? null : { plan: said }) });
  const now = Math.max(desk.now(), (was?.changed ?? 0) + 1);
  const next: VersionItem = { ...(item ? { ...item, at: was?.at ?? item.at, changed: now, from: was?.from ?? from } : { ...was!, changed: now, dropped: now }) };
  delete next.before;
  if (before.length) next.before = before;
  // One that comes back after it was taken off is there again
  const items = was ? version.items.map((i) => (i.id === id ? next : i)) : put(version.items, next);
  ledger.versions.set(version.id, { ...version, items });
}

const named = z.object({ name: is.text(1, 40) });
const itemPath = z.object({ id: is.id, itemId: is.id });
const itemBody = z.discriminatedUnion('as', [z.object({ as: z.literal('SAME'), from: is.changeDay }), z.object({ as: z.literal('OUT'), from: is.changeDay }), z.object({ as: z.literal('OWN'), from: is.changeDay, ...planFields })]);
const daysIn = (start: Day, end: Day) => (Date.parse(end) - Date.parse(start)) / 86_400_000 + 1;
const forward = (d: string) => Date.parse(d) <= Date.now() + 400 * 86_400_000;
const someDay = (name: string) => is.day(name).refine(forward, `${name} is too far ahead`);

export function versionRoutes(desk: Desk): Route[] {
  const { ledger } = desk;
  const iso = (ms: number) => new Date(ms).toISOString();
  const view = () => {
    const when = ledger.when();
    return {
      versions: ledger.versions
        .values()
        .sort((a, b) => a.at - b.at)
        .map((v) => ({ id: v.id, kind: v.kind, name: v.name, createdAt: iso(v.at), items: present(v.items).filter((i) => ledger.habits.get(i.id)).map((i) => ({ itemId: i.id, plan: i.plan, only: !!i.only })) })),
      switches: when.switches.map((s) => ({ id: s.id, versionId: s.version, startDate: s.start, endDate: s.end })),
      beside: when.beside,
      excused: when.excused.map((e) => ({ id: e.id, startDate: e.start, endDate: e.end, wanted: !!e.wanted })),
    };
  };
  const rowOf = <T extends { id: string; dropped?: number }>(rows: readonly T[], id: string, what: string): T => {
    const row = present(rows).find((r) => r.id === id);
    if (!row) throw notFound(what);
    return row;
  };
  const fits = (start: Day, end: Day) => {
    if (end < start) throw wrong('The last day is before the first', 'SWITCH_ENDS_BEFORE_START');
    if (daysIn(start, end) > MOST_DAYS) throw wrong('That is longer than a year', 'SWITCH_TOO_LONG');
  };
  const setExcused = (rows: ExcusedRow[]) => ledger.calendar.set('me', { ...calendar(desk), excused: rows.reduce<ExcusedRow[]>(put, calendar(desk).excused) });
  /** With another last day. Ended before it began: it never was. */
  const endedOn = <T extends SwitchRow | ExcusedRow>({ open: _open, ...row }: T & { open?: Day }, end: Day): T => ({ ...(row as unknown as T), end, changed: nowFor(desk, row), ...(end < row.start ? { end: row.end, dropped: nowFor(desk, row) } : null) });

  return [
    route('GET /routine/calendar', {}, () => ok(view())),
    route('POST /routine/versions', { body: z.object({ kind: versionKind, name: is.text(1, 40) }) }, ({ body, key }) => {
      const id = desk.newId(key);
      // Ramadan is one: asked for again, it is the one there is
      const there = ledger.versions.get(id) ?? (body.kind === 'OWN' ? undefined : ledger.versions.values().find((v) => v.kind === body.kind));
      if (there) return made({ ...view(), id: there.id }, 'Saved');
      if (ledger.versions.values().length >= MAX_VERSIONS) throw wrong(`There can be up to ${MAX_VERSIONS} other routines`, 'VERSIONS_FULL');
      const now = desk.now();
      ledger.versions.set(id, { id, kind: body.kind, name: body.name, at: now, changed: now, items: [] });
      return made({ ...view(), id }, 'Saved');
    }),
    route('PUT /routine/versions/{id}', { path: is.withId, body: named }, ({ path, body }) => {
      ledger.versions.set(path.id!, { ...versionIn(desk, path.id!), name: body.name, changed: desk.now() });
      return ok(view());
    }),
    // The days it was on stay as they were: what it said then is kept with it
    route('DELETE /routine/versions/{id}', { path: is.withId, body: z.object({ from: is.changeDay }) }, steady(desk, ({ path, body: { from } }) => {
      const version = versionIn(desk, path.id!);
      setSwitches(desk, calendar(desk).switches.map((r) => (r.version === version.id && r.dropped === undefined && lastOf(r) >= from ? endedOn(r, addDays(from, -1)) : r)));
      ledger.versions.set(version.id, { ...version, removed: from });
      ledger.versions.drop(version.id, desk.now());
      // What was only in it goes with it, with its days. What is in another too stays there
      for (const { id } of present(version.items).filter((i) => i.only)) {
        const h = ledger.habits.get(id);
        if (h && h.archived === undefined && !homesOf(desk, id).length && !(h.spans[h.spans.length - 1]!.endDate === null)) ledger.habits.set(id, { ...h, archived: desk.now(), changed: desk.now() });
      }
      return ok(view());
    })),
    route('PUT /routine/versions/{id}/items/{itemId}', { path: itemPath, body: itemBody }, steady(desk, ({ path, body }) => {
      const version = versionIn(desk, path.id!);
      const habit = ledger.habits.get(path.itemId!);
      if (!habit) throw notFound('Routine item');
      if (habit.kind === 'PRAYERS') throw new Refusal(400, 'The five prayers are in your main routine', 'PRAYERS_IN_EVERY_VERSION');
      // Taken out and put back (Undo) it is still only there, unless it has joined the routine since
      if (body.as === 'OWN' && !UNITS_OF[habit.kind].includes(body.unit)) throw wrong('That unit does not fit this kind of routine', 'ROUTINE_UNIT_MISMATCH');
      const only = version.items.some((i) => i.id === habit.id && i.only && (i.dropped === undefined || habit.spans[habit.spans.length - 1]!.endDate !== null)) || (habit.spans[habit.spans.length - 1]!.endDate !== null && homesOf(desk, habit.id).length > 0);
      const now = desk.now();
      if (body.as === 'SAME' || (body.as === 'OUT' && only)) setVersionItem(desk, version, null, body.from, habit.id);
      else {
        const { as: _as, from: _from, ...sent } = body;
        setVersionItem(desk, version, { id: habit.id, at: now, changed: now, plan: body.as === 'OUT' ? null : settled(habit.kind, sent as PlanSize), ...(only ? { only: true as const } : null) }, body.from);
      }
      return ok(view());
    })),

    route('POST /routine/switches', { body: z.object({ versionId: is.id, startDate: someDay('startDate'), endDate: someDay('endDate').nullable() }) }, steady(desk, ({ body, key }) => {
      const id = desk.newId(key);
      const { switches } = calendar(desk);
      if (switches.some((s) => s.id === id)) return made({ ...view(), id }, 'Saved');
      if (body.endDate !== null) fits(body.startDate, body.endDate);
      if (switches.length >= MAX_ROWS) throw wrong('There are too many to add another', 'SWITCHES_FULL');
      const now = desk.now();
      // The first one ever: from its first day they are on side by side
      const day = today(new Date(now));
      if (!present(calendar(desk).beside ?? []).length) begin(desk, body.startDate < day ? body.startDate : day);
      setSwitches(desk, [...switches, { id, at: now, changed: now, version: versionIn(desk, body.versionId).id, start: body.startDate, ...(body.endDate === null ? openFrom(body.startDate) : { end: body.endDate }) }]);
      return made({ ...view(), id }, 'Saved');
    })),
    route('PUT /routine/switches/{id}', { path: is.withId, body: z.object({ startDate: someDay('startDate').optional(), endDate: someDay('endDate').nullable() }) }, steady(desk, ({ path, body }) => {
      const { switches } = calendar(desk);
      const row = rowOf(switches, path.id!, 'Switch');
      const start = body.startDate ?? row.start;
      const { endDate } = body;
      if (endDate === null) {
        // Counted from today, when it has been on for long: an app before this one reads that day
        const now = today(new Date(desk.now()));
        setSwitches(desk, switches.map((s) => (s === row ? { ...row, start, ...openFrom(start > now ? start : now), changed: nowFor(desk, row) } : s)));
        return ok(view());
      }
      // One with no end can have been on for more than a year: only the days ahead are measured
      if (endDate >= start) fits(isOpen(row) && start < today(new Date(desk.now())) ? endDate : start, endDate);
      // Turned on twice over the same days (on two devices): it ends as one
      const same = (s: SwitchRow) => s !== row && s.dropped === undefined && s.version === row.version && s.start <= lastOf(row) && lastOf(s) >= row.start && lastOf(s) > endDate;
      setSwitches(desk, switches.map((s) => (s === row ? endedOn({ ...row, start }, endDate) : same(s) ? endedOn(s, endDate) : s)));
      return ok(view());
    })),
    route('DELETE /routine/switches/{id}', { path: is.withId }, steady(desk, ({ path }) => {
      const { switches } = calendar(desk);
      const row = rowOf(switches, path.id!, 'Switch');
      setSwitches(desk, switches.map((s) => (s === row ? endedOn(row, addDays(row.start, -1)) : s)));
      return ok(view());
    })),

    route('POST /routine/excused', { body: z.object({ startDate: is.loggedDay }) }, ({ body, key }) => {
      const id = desk.newId(key);
      const { excused } = calendar(desk);
      // Already on: a second switch-on changes nothing
      const on = present(excused).find((e) => e.id === id || e.end === null);
      if (on) return made({ ...view(), id: on.id }, 'Saved');
      if (excused.length >= MAX_ROWS) throw wrong('There are too many to add another', 'EXCUSED_FULL');
      const now = desk.now();
      // Always days of their own, so that taking them off again takes nothing else along
      setExcused([{ id, at: now, changed: now, start: body.startDate, end: null }]);
      return made({ ...view(), id }, 'Saved');
    }),
    route('PUT /routine/excused/{id}', { path: is.withId, body: z.object({ endDate: is.day('endDate').nullable().optional(), wanted: z.literal(true).optional() }) }, ({ path, body }) => {
      const { excused } = calendar(desk);
      // Taken off and put back (Undo): the same days are there again
      const { dropped: was, ...row } = excused.find((e) => e.id === path.id) ?? rowOf(excused, path.id!, 'Excused days');
      // "Still wanted", said on another device to days that were taken off meanwhile, doesn't bring them back
      if (was !== undefined && body.endDate === undefined) return ok(view());
      const end = body.endDate === undefined ? row.end : body.endDate;
      const next = (e: ExcusedRow) => (end !== null ? endedOn(e, end) : { ...e, end, changed: nowFor(desk, e) });
      // Begun on two devices: they end as one
      const open = end === null ? [] : present(excused).filter((e) => e.id !== row.id && e.end === row.end);
      setExcused([{ ...next(row), ...(body.wanted ? { wanted: true as const } : null) }, ...open.map(next)]);
      return ok(view());
    }),
  ];
}
