import { z } from 'zod';
import { versionKind } from '@/api/schemas';
import { addDays } from '@/features/rhythm/dates';
import type { Day } from '@/features/shared/dates';
import { heldUntil, withSwitch, type Stamp } from '../calendar';
import { present, put } from '../ledger';
import type { CalendarRecord, ExcusedRow, PlanSize, SwitchRow, VersionItem, VersionRecord } from '../record';
import { made, notFound, ok, Refusal, route, wrong, type Route } from './answers';
import * as is from './checks';
import type { Desk } from './desk';
import { planFields, settled } from './plans';

/** The versions of the routine (Ramadan, travel, a hard week), when each is on, and the excused days. */

const MAX_VERSIONS = 20;
/** Far more than a life of Ramadans and journeys; it only keeps a mistake from growing. */
const MAX_ROWS = 1000;
const MOST_DAYS = 366;

const calendar = (desk: Desk): CalendarRecord => desk.ledger.calendar.get('me') ?? { switches: [], excused: [] };
const setSwitches = (desk: Desk, switches: SwitchRow[]) => desk.ledger.calendar.set('me', { ...calendar(desk), switches });
const stampOf = (desk: Desk): Stamp => ({ now: (row) => Math.max(desk.now(), row.changed + 1), newId: () => desk.newId() });

export function versionIn(desk: Desk, id: string): VersionRecord {
  const found = desk.ledger.versions.get(id);
  if (!found) throw notFound('Version');
  return found;
}

/** Changes what a version says of a habit from a day on; null: the habit is as usual again. The days before keep what it said then. */
export function setVersionItem(desk: Desk, version: VersionRecord, item: VersionItem | null, from: Day, id = item!.id): void {
  const { ledger } = desk;
  setSwitches(desk, heldUntil(calendar(desk).switches, version, from, stampOf(desk)));
  const was = version.items.find((i) => i.id === id);
  if (!item && !was) return;
  const now = Math.max(desk.now(), (was?.changed ?? 0) + 1);
  const next: VersionItem = item ? { ...item, at: was?.at ?? item.at, changed: now } : { ...was!, changed: now, dropped: now };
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
  const today = () => iso(desk.now()).slice(0, 10);
  const view = () => {
    const when = ledger.when();
    return {
      versions: ledger.versions
        .values()
        .sort((a, b) => a.at - b.at)
        .map((v) => ({ id: v.id, kind: v.kind, name: v.name, createdAt: iso(v.at), items: present(v.items).filter((i) => ledger.habits.get(i.id)).map((i) => ({ itemId: i.id, plan: i.plan, only: !!i.only })) })),
      switches: when.switches.map((s) => ({ id: s.id, versionId: s.version, startDate: s.start, endDate: s.end })),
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
  const setExcused = (row: ExcusedRow) => ledger.calendar.set('me', { ...calendar(desk), excused: put(calendar(desk).excused, row) });

  return [
    route('GET /routine/calendar', {}, () => ok(view())),
    route('POST /routine/versions', { body: z.object({ kind: versionKind, name: is.text(1, 40) }) }, ({ body, key }) => {
      const id = desk.newId(key);
      // Ramadan is one: asked for again, it is the one there is
      const there = ledger.versions.get(id) ?? (body.kind === 'OWN' ? undefined : ledger.versions.values().find((v) => v.kind === body.kind));
      if (there) return made(view(), 'Saved');
      if (ledger.versions.values().length >= MAX_VERSIONS) throw wrong(`There can be up to ${MAX_VERSIONS} versions`, 'VERSIONS_FULL');
      const now = desk.now();
      ledger.versions.set(id, { id, kind: body.kind, name: body.name, at: now, changed: now, items: [] });
      return made(view(), 'Saved');
    }),
    route('PUT /routine/versions/{id}', { path: is.withId, body: named }, ({ path, body }) => {
      ledger.versions.set(path.id!, { ...versionIn(desk, path.id!), name: body.name, changed: desk.now() });
      return ok(view());
    }),
    route('DELETE /routine/versions/{id}', { path: is.withId }, ({ path }) => {
      const version = versionIn(desk, path.id!);
      const from = today();
      const { now } = stampOf(desk);
      const rows = heldUntil(calendar(desk).switches, version, from, stampOf(desk));
      setSwitches(desk, rows.map((r) => (r.version === version.id && r.dropped === undefined && r.start >= from ? { ...r, changed: now(r), dropped: now(r) } : r)));
      ledger.versions.drop(version.id, desk.now());
      return ok(view());
    }),
    route('PUT /routine/versions/{id}/items/{itemId}', { path: itemPath, body: itemBody }, ({ path, body }) => {
      const version = versionIn(desk, path.id!);
      const habit = ledger.habits.get(path.itemId!);
      if (!habit) throw notFound('Routine item');
      if (habit.kind === 'PRAYERS') throw new Refusal(400, 'The five prayers are in every version', 'PRAYERS_IN_EVERY_VERSION');
      // Taken out and put back (Undo) it is still only there, unless it has joined the routine since
      const only = version.items.some((i) => i.id === habit.id && i.only && (i.dropped === undefined || habit.spans[habit.spans.length - 1]!.endDate !== null));
      const now = desk.now();
      if (body.as === 'SAME' || (body.as === 'OUT' && only)) setVersionItem(desk, version, null, body.from, habit.id);
      else {
        const { as: _as, from: _from, ...sent } = body;
        setVersionItem(desk, version, { id: habit.id, at: now, changed: now, plan: body.as === 'OUT' ? null : settled(habit.kind, sent as PlanSize), ...(only ? { only: true as const } : null) }, body.from);
      }
      return ok(view());
    }),

    route('POST /routine/switches', { body: z.object({ versionId: is.id, startDate: someDay('startDate'), endDate: someDay('endDate') }) }, ({ body, key }) => {
      const id = desk.newId(key);
      const { switches } = calendar(desk);
      if (switches.some((s) => s.id === id)) return made(view(), 'Saved');
      fits(body.startDate, body.endDate);
      if (switches.length >= MAX_ROWS) throw wrong('There are too many to add another', 'SWITCHES_FULL');
      const now = desk.now();
      setSwitches(desk, withSwitch(switches, { id, at: now, changed: now, version: versionIn(desk, body.versionId).id, start: body.startDate, end: body.endDate }, stampOf(desk)));
      return made(view(), 'Saved');
    }),
    route('PUT /routine/switches/{id}', { path: is.withId, body: z.object({ startDate: someDay('startDate').optional(), endDate: someDay('endDate') }) }, ({ path, body }) => {
      const { switches } = calendar(desk);
      const row = rowOf(switches, path.id!, 'Switch');
      const start = body.startDate ?? row.start;
      const changed = stampOf(desk).now(row);
      // Ended before it began: it never was
      if (body.endDate < start) setSwitches(desk, switches.map((s) => (s === row ? { ...row, changed, dropped: changed } : s)));
      else {
        fits(start, body.endDate);
        setSwitches(desk, withSwitch(switches, { ...row, start, end: body.endDate, changed }, stampOf(desk)));
      }
      return ok(view());
    }),
    route('DELETE /routine/switches/{id}', { path: is.withId }, ({ path }) => {
      const { switches } = calendar(desk);
      const row = rowOf(switches, path.id!, 'Switch');
      const changed = stampOf(desk).now(row);
      setSwitches(desk, switches.map((s) => (s === row ? { ...row, changed, dropped: changed } : s)));
      return ok(view());
    }),

    route('POST /routine/excused', { body: z.object({ startDate: is.loggedDay }) }, ({ body, key }) => {
      const id = desk.newId(key);
      const { excused } = calendar(desk);
      // Already on: a second switch-on changes nothing
      if (present(excused).some((e) => e.id === id || e.end === null)) return made(view(), 'Saved');
      if (excused.length >= MAX_ROWS) throw wrong('There are too many to add another', 'EXCUSED_FULL');
      const now = desk.now();
      // Taken up again the day after it ended (or before): one stretch
      const near = present(excused).find((e) => e.end !== null && e.end >= addDays(body.startDate, -1));
      setExcused(near ? { ...near, start: near.start < body.startDate ? near.start : body.startDate, end: null, changed: Math.max(now, near.changed + 1) } : { id, at: now, changed: now, start: body.startDate, end: null });
      return made(view(), 'Saved');
    }),
    route('PUT /routine/excused/{id}', { path: is.withId, body: z.object({ endDate: is.day('endDate').nullable().optional(), wanted: z.literal(true).optional() }) }, ({ path, body }) => {
      const row = rowOf(calendar(desk).excused, path.id!, 'Excused days');
      const changed = Math.max(desk.now(), row.changed + 1);
      const end = body.endDate === undefined ? row.end : body.endDate;
      // Ended before they began: they never were
      setExcused(end !== null && end < row.start ? { ...row, changed, dropped: changed } : { ...row, end, changed, ...(body.wanted ? { wanted: true as const } : null) });
      return ok(view());
    }),
  ];
}
