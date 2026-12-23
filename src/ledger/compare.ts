import { LIST_NAMES } from './catalogue';
import type { Reader } from './import';

/**
 * Holds two servers' answers about one person against each other: today's
 * server and the one inside the app, or the app before and after a move. Every
 * entry, list, habit, goal and report is read from both. An empty answer means
 * nothing was lost and nothing changed.
 */
export interface Pairing {
  /** What the first calls by one id, the second may by another: built-in items have a key here and an id there. */
  ids: Map<string, string>;
  /** Fields that can't be the same on both. */
  skip: ReadonlySet<string>;
}

const isId = (value: unknown): value is string => typeof value === 'string' && /^c[a-z0-9]{20,}$/.test(value);

export function differences(a: any, b: any, at: string, { ids, skip }: Pairing, found: string[], most = 5): void {
  if (found.length >= most) return;
  if (isId(a) && typeof b === 'string') {
    const known = ids.get(a);
    if (known === undefined) ids.set(a, b);
    else if (known !== b) found.push(`${at}: another item (${known} for ${b})`);
    return;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) found.push(`${at}: ${a.length} there, ${b.length} here`);
    else a.forEach((x, i) => differences(x, b[i], `${at}[${i}]`, { ids, skip }, found, most));
    return;
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) if (!skip.has(key)) differences(a[key], b[key], `${at}.${key}`, { ids, skip }, found, most);
    return;
  }
  if (a !== b) found.push(`${at}: ${JSON.stringify(a)} there, ${JSON.stringify(b)} here`);
}

type Row = { id: string; name?: string; createdAt?: string };
const by = (key: (row: Row) => string) => (x: Row, y: Row) => (key(x) < key(y) ? -1 : key(x) > key(y) ? 1 : 0);

/**
 * Where the order says nothing, both are put in one: names (each has its own
 * rule for Ä and capitals), and a day's entries made at the very same moment.
 */
function ordered(data: any): any {
  if (Array.isArray(data)) return data[0]?.name === undefined ? data : [...data].sort(by((r) => `${r.name}\n${r.id}`));
  if (!data || typeof data !== 'object') return data;
  return Object.fromEntries(Object.entries(data).map(([area, rows]) => [area, Array.isArray(rows) && rows[0]?.createdAt ? [...rows].sort(by((r) => `${r.createdAt}\n${r.id}`)) : rows]));
}

const LOGS = ['prayers/daily', 'prayers/other', 'quran', 'dhikr', 'fasting', 'charity', 'islamic-study', 'skills', 'fitness', 'nutrition', 'sleep', 'fitrah-practices', 'intentions', 'tasks'];
/** A built-in item has no day it was made here; the rest are kept as they were, but a habit's last change isn't given. */
const SKIP = new Set(['userId', 'isActive', 'lastFetchedAt', 'usageCount']);

/** Everything about a person, read from both. The first difference of each request is enough to stop a move. */
export async function compareAccounts(there: Reader, here: Reader, today: string): Promise<{ asked: number; found: string[] }> {
  const pairing: Pairing = { ids: new Map(), skip: SKIP };
  const found: string[] = [];
  let asked = 0;
  const ask = async (path: string, query?: Record<string, string>, skip: readonly string[] = []) => {
    const [a, b] = [ordered(await there(path, query)), ordered(await here(path, query))];
    asked += 1;
    const wrong: string[] = [];
    differences(a, b, path, { ids: pairing.ids, skip: skip.length ? new Set([...SKIP, ...skip]) : SKIP }, wrong, 3);
    found.push(...wrong);
    return a;
  };
  const builtIn = ['createdAt', 'updatedAt'];

  for (const list of LIST_NAMES) await ask(`/customization/${list}`, { includeArchived: 'true' }, builtIn);
  const skills = await ask('/customization/skills', { includeArchived: 'true' });
  for (const { id } of skills) await ask(`/customization/skills/${id}/topics`, { includeArchived: 'true' });
  await ask('/customization/intentions', { includeArchived: 'true' });
  for (const log of LOGS) for (let page = 1, pages = 1; page <= pages; page++) pages = (await ask(`/tracking/${log}`, { page: String(page), limit: '100' }, builtIn)).totalPages;
  await ask('/routine/items');
  await ask('/routine/goals');
  await ask('/users/profile');
  const { date: first } = await ask('/tracking/summary/first-day');
  if (first) {
    const next = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00.000Z`) + n * 86_400_000).toISOString().slice(0, 10);
    for (let start = first as string; start <= today; start = next(start, 366)) {
      const range = { startDate: start, endDate: next(start, 365) };
      await ask('/tracking/summary/insights', { ...range, today });
      const { days } = await ask('/tracking/summary/days', range);
      for (const { date, counts } of days as { date: string; counts: Record<string, number> }[]) if (counts.routine) await ask('/tracking/summary', { date }, builtIn);
    }
  }
  return { asked, found };
}
