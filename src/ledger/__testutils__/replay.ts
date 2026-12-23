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
const TIMES = new Set(['createdAt', 'updatedAt', 'lastFetchedAt', 'archivedAt']);
const OURS = /^\/(tracking|customization|routine|reference|prayer-times|users\/(profile|onboarding))/;
const isId = (value: unknown): value is string => typeof value === 'string' && /^c[a-z0-9]{20,}$/.test(value);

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
  const differences: Difference[] = [];
  let asked = 0;

  const translate = (value: any): any => {
    if (typeof value === 'string') return toLocal.get(value) ?? value;
    if (Array.isArray(value)) return value.map(translate);
    return value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, translate(v)])) : value;
  };
  const compare = (real: any, local: any, at: string, found: string[]): void => {
    if (found.length > 3) return;
    if (isId(real) && typeof local === 'string') {
      const known = toLocal.get(real);
      if (known === undefined) toLocal.set(real, local);
      else if (known !== local) found.push(`${at}: another item (${known} for ${local})`);
      return;
    }
    if (Array.isArray(real) && Array.isArray(local)) {
      if (real.length !== local.length) found.push(`${at}: ${real.length} there, ${local.length} here`);
      else real.forEach((r, i) => compare(r, local[i], `${at}[${i}]`, found));
      return;
    }
    if (real && local && typeof real === 'object' && typeof local === 'object') {
      for (const key of new Set([...Object.keys(real), ...Object.keys(local)])) {
        if (TIMES.has(key)) {
          if ((real[key] == null) !== (local[key] == null) && key === 'archivedAt') found.push(`${at}.${key}: ${real[key]} there, ${local[key]} here`);
        } else compare(real[key], local[key], `${at}.${key}`, found);
      }
      return;
    }
    if (real !== local) found.push(`${at}: ${JSON.stringify(real)} there, ${JSON.stringify(local)} here`);
  };

  for (const r of recorded) {
    if (!r.user || !OURS.test(r.path) || r.status === 401 || r.status === 429) continue;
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
    else compare(r.answer, local.body, 'answer', found);
    if (found.length) differences.push({ test: r.test, ask: `${r.method} ${r.path} ${JSON.stringify(r.body ?? null).slice(0, 160)}`, what: found.join('; ') });
  }
  return { asked, differences, shelves, people: people.size };
}
