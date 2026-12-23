import { z } from 'zod';
import { LIST_NAMES, LISTS, type ListName } from '../catalogue';
import type { Ledger } from '../ledger';
import type { IntentionRecord, OwnItem, SkillRecord, TopicRecord } from '../record';
import { gone, made, notFound, ok, Refusal, route, type Route } from './answers';
import * as is from './checks';
import type { Desk } from './desk';
import { builtInRows, intentionRowOf, ownRow, skillRowOf, topicRowOf } from './rows';

/**
 * The person's own lists: ten that have built-in items beside theirs, and
 * their skills, topics and intentions. All add, rename, put away, bring back
 * and delete by the same rules, so those are written once, over a `Drawer`.
 */

interface Thing {
  id: string;
  name: string;
  at: number;
  changed: number;
  archived?: number;
}
interface Drawer<T extends Thing> {
  /** What one is called in an answer. */
  one: string;
  many: string;
  all: () => T[];
  /** Built-in rows beside them, which can't be changed. */
  fixed: () => { id: string; name: string; isActive?: unknown }[];
  set: (thing: T) => void;
  drop: (id: string) => void;
  row: (thing: T) => Record<string, unknown>;
  uses: Map<string, number>;
  /** What stands in the way of deleting one, when it isn't only its own uses. */
  blocked?: (thing: T) => number;
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'en');

/** How many entries name each item, for "used 12 times" and before a delete. */
function usesIn(ledger: Ledger): Record<'items' | 'topics' | 'intentions', Map<string, number>> {
  const items = new Map<string, number>();
  const topics = new Map<string, number>();
  const intentions = new Map<string, number>();
  const count = (of: Map<string, number>, id: string | undefined) => {
    if (id !== undefined) of.set(id, (of.get(id) ?? 0) + 1);
  };
  for (const day of ledger.days.values()) {
    for (const e of day.prayers ?? []) count(items, e.place);
    for (const key of ['otherPrayers', 'dhikr', 'fasting', 'charity'] as const) for (const e of day[key] ?? []) count(items, e.type);
    for (const e of day.study ?? []) {
      count(items, e.subject);
      count(items, e.mode);
    }
    for (const e of day.movement ?? []) count(items, e.activity);
    for (const e of day.food ?? []) count(items, e.food);
    for (const e of day.fitrah ?? []) e.practices.forEach((p) => count(items, p));
    for (const e of day.skills ?? []) {
      count(items, e.skill);
      count(topics, e.topic);
    }
    for (const e of day.tasks ?? []) count(intentions, e.intention);
  }
  for (const h of ledger.holds.values()) count(intentions, h.intention);
  return { items, topics, intentions };
}

const withUses = <T extends Thing>(drawer: Drawer<T>, rows: { id: string }[]) => rows.map((r) => ({ ...r, usageCount: drawer.uses.get(r.id) ?? 0 }));

function listed<T extends Thing>(drawer: Drawer<T>, archivedToo: boolean) {
  const own = drawer.all().filter((t) => archivedToo || t.archived === undefined);
  return withUses(drawer, [...drawer.fixed().filter((f) => f.isActive !== false).sort(byName), ...own.sort(byName).map(drawer.row)] as { id: string }[]);
}
function mine<T extends Thing>(drawer: Drawer<T>, id: string): T {
  const thing = drawer.all().find((t) => t.id === id);
  if (thing) return thing;
  if (drawer.fixed().some((f) => f.id === id)) throw new Refusal(403, 'Cannot modify system defaults');
  throw notFound(drawer.one);
}
/** Names are compared without regard to capitals, with the person's own and the built-in ones. */
function nameFree<T extends Thing>(drawer: Drawer<T>, name: string | undefined, except?: string): void {
  if (name === undefined) return;
  const own = drawer.all().find((t) => t.id !== except && same(t.name, name));
  const taken = own ?? drawer.fixed().find((f) => f.isActive !== false && same(f.name, name));
  if (taken) throw new Refusal(409, 'An item with this name already exists', undefined, own?.archived !== undefined ? { archived: true, id: own.id } : undefined);
}
function setArchived<T extends Thing>(desk: Desk, drawer: Drawer<T>, thing: T, archived: boolean) {
  if ((thing.archived !== undefined) !== archived) {
    const now = desk.now();
    const { archived: _was, ...rest } = thing;
    drawer.set({ ...rest, changed: now, ...(archived ? { archived: now } : null) } as T);
  }
  return ok(drawer.row(drawer.all().find((t) => t.id === thing.id)!), `${drawer.one} ${archived ? 'archived' : 'unarchived'} successfully`);
}
function removed<T extends Thing>(drawer: Drawer<T>, thing: T) {
  const usageCount = drawer.blocked?.(thing) ?? drawer.uses.get(thing.id) ?? 0;
  if (usageCount) throw new Refusal(409, 'Cannot delete: item is referenced in existing tracking logs', 'ITEM_IN_USE', { usageCount, canArchive: thing.archived === undefined });
  drawer.drop(thing.id);
  return gone;
}

const listQuery = z.object({ includeArchived: z.enum(['true', 'false']).optional() });
const archivedToo = (query: { includeArchived?: string }) => query.includeArchived === 'true';

/** The seven requests of one drawer. `extra` are the fields an item has besides its name. */
function routesOf<T extends Thing>(
  desk: Desk,
  at: `/${string}`,
  open: (path: Record<string, string>) => Drawer<T>,
  { idName = 'id', edit = 'PUT', path = is.withId, longest = 100, create, update, fresh, changes }: {
    idName?: string;
    edit?: 'PUT' | 'PATCH';
    path?: z.ZodType;
    longest?: number;
    create?: z.ZodType;
    update?: z.ZodType;
    fresh: (body: any) => Partial<T>;
    changes?: (body: any) => Partial<T>;
  },
): Route[] {
  const one = `${at}/{${idName}}` as const;
  const outer = at.includes('{') ? z.object({ skillId: is.id }) : undefined;
  const name = z.object({ name: is.text(2, longest) });
  return [
    route(`GET ${at}`, { path: outer, query: listQuery }, ({ path, query }) => {
      const drawer = open(path);
      return ok(listed(drawer, archivedToo(query)), `${drawer.many} retrieved successfully`);
    }),
    route(`POST ${at}`, { path: outer, body: create ?? name }, ({ path, body, key }) => {
      const drawer = open(path);
      const id = desk.newId(key);
      const already = key ? drawer.all().find((t) => t.id === id) : undefined;
      if (!already) {
        nameFree(drawer, body.name);
        const now = desk.now();
        drawer.set({ id, name: body.name, at: now, changed: now, ...fresh(body) } as unknown as T);
      }
      return made(drawer.row(drawer.all().find((t) => t.id === id)!), `${drawer.one} created successfully`);
    }),
    route(`${edit} ${one}`, { path, body: update ?? name }, ({ path, body }) => {
      const drawer = open(path);
      const thing = mine(drawer, path[idName]!);
      nameFree(drawer, body.name, thing.id);
      drawer.set({ ...thing, ...(body.name !== undefined ? { name: body.name } : null), ...changes?.(body), changed: desk.now() });
      return ok(drawer.row(drawer.all().find((t) => t.id === thing.id)!), `${drawer.one} updated successfully`);
    }),
    route(`DELETE ${one}`, { path }, ({ path }) => {
      const drawer = open(path);
      return removed(drawer, mine(drawer, path[idName]!));
    }),
    ...(['archive', 'unarchive'] as const).map((what) =>
      route(`POST ${one}/${what}`, { path }, ({ path }) => {
        const drawer = open(path);
        return setArchived(desk, drawer, mine(drawer, path[idName]!), what === 'archive');
      }),
    ),
  ];
}

const PLURAL: Record<ListName, string> = {
  'prayer-locations': 'Prayer locations', 'other-prayer-types': 'Other prayer types', 'dhikr-types': 'Dhikr types', 'fasting-types': 'Fasting types', 'charity-types': 'Charity types',
  'islamic-study-subjects': 'Islamic study subjects', 'study-modes': 'Study modes', 'fitness-activities': 'Fitness activities', 'nutrition-foods': 'Nutrition foods', 'fitrah-practices': 'Fitrah practices',
};

export function listRoutes(desk: Desk): Route[] {
  const { ledger } = desk;
  const listDrawer = (list: ListName): Drawer<OwnItem> => ({
    one: LISTS[list].label, many: PLURAL[list],
    all: () => [...ledger.own(list)],
    fixed: () => builtInRows(list),
    set: (item) => ledger.setOwn(list, ledger.own(list).some((i) => i.id === item.id) ? ledger.own(list).map((i) => (i.id === item.id ? item : i)) : [...ledger.own(list), item]),
    drop: (id) => ledger.setOwn(list, ledger.own(list).filter((i) => i.id !== id)),
    row: (item) => ownRow(desk, list, item),
    uses: usesIn(ledger).items,
  });
  const skills = (): Drawer<SkillRecord> => {
    const { items } = usesIn(ledger);
    return {
      one: 'Skill', many: 'Skills', all: ledger.skills.values, fixed: () => [],
      set: (s) => ledger.skills.set(s.id, s), drop: ledger.skills.delete.bind(ledger.skills), row: (s) => skillRowOf(desk, s), uses: items,
    };
  };
  const topics = ({ skillId }: Record<string, string>): Drawer<TopicRecord> => {
    const skill = () => ledger.skills.get(skillId!);
    if (!skill()) throw notFound('Skill');
    const put = (list: TopicRecord[]) => ledger.skills.set(skillId!, { ...skill()!, topics: list });
    return {
      one: 'Skill topic', many: 'Skill topics', all: () => [...skill()!.topics], fixed: () => [],
      set: (t) => put(skill()!.topics.some((x) => x.id === t.id) ? skill()!.topics.map((x) => (x.id === t.id ? t : x)) : [...skill()!.topics, t]),
      drop: (id) => put(skill()!.topics.filter((t) => t.id !== id)),
      row: (t) => topicRowOf(skillId!, t), uses: usesIn(ledger).topics,
    };
  };
  const intentions = (): Drawer<IntentionRecord> => ({
    one: 'Intention', many: 'Intentions', all: ledger.intentions.values, fixed: () => [],
    set: (i) => ledger.intentions.set(i.id, i), drop: ledger.intentions.delete.bind(ledger.intentions), row: (i) => intentionRowOf(desk, i), uses: usesIn(ledger).intentions,
  });

  return [
    ...LIST_NAMES.flatMap((list) => {
      if (list !== 'other-prayer-types') return routesOf(desk, `/customization/${list}`, () => listDrawer(list), { fresh: () => ({}) });
      const rakahs = (body: { requiresRakahCount?: boolean }) => (body.requiresRakahCount === undefined ? {} : { rakahs: body.requiresRakahCount });
      return routesOf(desk, `/customization/${list}`, () => listDrawer(list), {
        create: z.object({ name: is.text(2, 100), requiresRakahCount: z.boolean() }),
        update: z.object({ name: is.text(2, 100).optional(), requiresRakahCount: z.boolean().optional() }).refine((b) => b.name !== undefined || b.requiresRakahCount !== undefined, { message: 'At least one field must be provided' }),
        fresh: rakahs,
        changes: rakahs,
      });
    }),
    ...routesOf(desk, '/customization/skills', skills, { fresh: () => ({ topics: [] }) }),
    ...routesOf(desk, '/customization/skills/{skillId}/topics', topics, {
      idName: 'topicId',
      edit: 'PATCH',
      path: z.object({ skillId: is.id, topicId: is.id }),
      update: z.object({ name: is.text(2, 100).optional(), isPending: z.boolean().optional() }),
      fresh: () => ({ pending: true }),
      changes: (b) => (b.isPending === undefined ? {} : { pending: b.isPending }),
    }),
    ...routesOf(desk, '/customization/intentions', intentions, { longest: 200, fresh: () => ({}) }),
  ];
}
