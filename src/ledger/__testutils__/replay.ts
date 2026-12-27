import { differences } from './compare';
import { Ledger, MemoryShelf } from '../ledger';
import { localServer, type Asked, type World } from '../server';

/** One request the server's own tests made, and what it answered (scripts/record in the task's notes says how). */
export interface Recorded {
  test: string;
  at: number;
  method: string;
  /** After /v1, with its query. */
  path: string;
  params?: Record<string, unknown> | null;
  body?: unknown;
  /** Whose it was; null when nobody was signed in. */
  user: string | null;
  key?: string | null;
  status: number;
  answer: any;
}
export interface Difference {
  test: string;
  ask: string;
  what: string;
}

/** Never compared: the two were made at different moments, and only the server has asked the times service. */
/** Fields that can't be the same, and those that came after the server's last day. */
const SINCE = new Set(['createdAt', 'updatedAt', 'lastFetchedAt', 'archivedAt', 'userId', 'asrMethod', 'usual', 'pausedDays', 'askedDays', 'weeks', 'sex']);
const OURS = /^\/(tracking|customization|routine|reference|prayer-times|users\/(profile|onboarding))/;

/** The places the tests use. */
const ZONES: Record<number, string> = { 0: 'Europe/London', [-2]: 'Europe/London', 55: 'Asia/Dubai', 67: 'Asia/Karachi' };
const WORLD: World = { zoneOf: (_latitude, longitude) => ZONES[Math.round(longitude)] ?? 'UTC', times: () => ({ fajr: '05:00', sunrise: '06:30', zuhr: '12:15', asr: '15:30', maghrib: '18:00', isha: '19:30' }) };

/**
 * Asks this app's own server everything the real one was asked, in the same
 * order at the same times, and lists every answer that isn't the same. The two
 * give things different ids, so each pair is noted the first time it's seen.
 */
export async function replay(recorded: Recorded[], setNow: (ms: number) => void) {
  const toLocal = new Map<string, string>();
  const people = new Map<string, (asked: Asked) => ReturnType<ReturnType<typeof localServer>>>();
  const shelves: MemoryShelf[] = [];
  const wrong: Difference[] = [];
  let asked = 0;

  const translate = (value: any): any => {
    if (typeof value === 'string') return toLocal.get(value) ?? value;
    if (Array.isArray(value)) return value.map(translate);
    return value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, translate(v)])) : value;
  };
  // More than 400 people: each goes after their last request, or together they fill the memory
  const ours = recorded.filter((r): r is Recorded & { user: string } => !!r.user && OURS.test(r.path) && r.status !== 401 && r.status !== 429);
  const last = new Map(ours.map((r) => [r.user, r]));
  for (const r of ours) {
    setNow(r.at);
    let ask = people.get(r.user);
    if (!ask) {
      const shelf = new MemoryShelf();
      shelves.push(shelf);
      const userId = r.user;
      ask = localServer({ ledger: await Ledger.open(shelf), userId, account: () => ({ id: userId }), world: WORLD, now: () => r.at });
      people.set(r.user, ask);
    }
    const [path, search] = r.path.split('?') as [string, string | undefined];
    const query = { ...Object.fromEntries(new URLSearchParams(search ?? '')), ...Object.fromEntries(Object.entries(r.params ?? {}).map(([k, v]) => [k, String(v)])) };
    const local = await ask({ method: r.method as Asked['method'], path: path.split('/').map(translate).join('/'), query, body: translate(r.body ?? undefined), ...(r.key ? { key: r.key } : null) });
    asked += 1;
    const found: string[] = [];
    if (local.status !== r.status) found.push(`status ${r.status} there, ${local.status} here (${JSON.stringify(local.status > 300 ? local.body : r.answer).slice(0, 200)})`);
    else differences(r.answer, local.body, 'answer', { ids: toLocal, skip: SINCE }, found);
    if (last.get(r.user) === r) people.delete(r.user);
    if (found.length) wrong.push({ test: r.test, ask: `${r.method} ${r.path} ${JSON.stringify(r.body ?? null).slice(0, 160)}`, what: found.join('; ') });
  }
  return { asked, differences: wrong, shelves, people: last.size };
}
