/**
 * Two devices changed the same record without having seen each other's change.
 * This makes one record of the two, and nothing either of them added is lost.
 *
 * One rule: of two versions of the same thing the later wins, and of a thing
 * and its removal the later wins too. What counts as a thing is told from the
 * record's shape, so what a newer app adds is merged as well:
 *
 * | In a record | Is |
 * | --- | --- |
 * | A list of rows with an `id` and a `changed` | A thing each |
 * | `ticks` | A thing for each habit |
 * | `gone` | When things were removed, by their id |
 * | A part with a `changed` of its own | A thing |
 * | `x` beside `xAt` | A thing, changed at `xAt`. Both are there from the start |
 * | All the rest | One thing together, changed at `changed` |
 *
 * Whoever merges, in whatever order and however often, gets the same record:
 * merge.test.ts tries thousands.
 */
type Json = Record<string, any>;

/** The same text for the same contents, whichever device wrote them down. */
export function plainText(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(plainText).join(',')}]`;
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  return `{${Object.keys(value)
    .filter((k) => (value as Json)[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${plainText((value as Json)[k])}`)
    .join(',')}}`;
}

const isObject = (value: unknown): value is Json => value !== null && typeof value === 'object' && !Array.isArray(value);
const timeOf = (thing: unknown): number => (isObject(thing) && typeof thing.changed === 'number' ? thing.changed : 0);
/** Of two at the very same moment neither is later: any rule will do, as long as it's the same everywhere. */
const larger = <T>(a: T, b: T): T => (plainText(a) >= plainText(b) ? a : b);
const later = <T>(a: T, b: T, timeA = timeOf(a), timeB = timeOf(b)): T => (timeA !== timeB ? (timeA > timeB ? a : b) : larger(a, b));

type Row = Json & { id: string; changed: number };
const isRow = (value: unknown): value is Row => isObject(value) && typeof value.id === 'string' && typeof value.changed === 'number';
const areRows = (value: unknown): value is Row[] => Array.isArray(value) && value.length > 0 && value.every(isRow);
const sorted = <T>(entries: [string, T][]): Record<string, T> => Object.fromEntries(entries.sort(([p], [q]) => (p < q ? -1 : 1)));

export function merged<T extends object>(first: T, second: T): T {
  const [a, b] = [first as Json, second as Json];
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  const gone: Record<string, number> = { ...a.gone };
  for (const [id, when] of Object.entries((b.gone ?? {}) as Record<string, number>)) gone[id] = Math.max(gone[id] ?? 0, when);

  /** Every thing of both as it was last changed, without the ones removed at or after that. */
  const pooled = (x: [string, Json][], y: [string, Json][], mark = '') => {
    const all = new Map(x);
    for (const [id, thing] of y) all.set(id, all.has(id) ? later(all.get(id)!, thing) : thing);
    return [...all].filter(([id, thing]) => {
      const when = gone[mark + id];
      if (when !== undefined && timeOf(thing) <= when) return false;
      delete gone[mark + id];
      return true;
    });
  };

  const result: Json = {};
  const rest: [Json, Json] = [{}, {}];
  // A day and a list have no time of their own: they are only what they hold
  const alone = timeOf(a) > 0 || timeOf(b) > 0;
  for (const key of keys) {
    const [x, y] = [a[key], b[key]];
    if (key === 'gone' || (!alone && !areRows(x) && !areRows(y) && (Array.isArray(x) || Array.isArray(y)))) continue;
    if (key === 'ticks') {
      const ticks = pooled(Object.entries(x ?? {}), Object.entries(y ?? {}), 'tick/');
      if (ticks.length) result.ticks = sorted(ticks);
    } else if (areRows(x) || areRows(y)) {
      const pairs = (rows: Row[] = []) => rows.map((r): [string, Row] => [r.id, r]);
      const rows = pooled(pairs(x), pairs(y)).map(([, r]) => r);
      if (rows.length || alone) result[key] = rows.sort((p, q) => p.at - q.at || (p.id < q.id ? -1 : 1));
    } else if (timeOf(x) || timeOf(y)) {
      result[key] = timeOf(x) && timeOf(y) ? later(x, y) : timeOf(x) ? x : y;
    } else if (key.endsWith('At') && keys.has(key.slice(0, -2))) {
      result[key] = Math.max(x ?? 0, y ?? 0);
    } else if (keys.has(`${key}At`)) {
      result[key] = later({ of: x }, { of: y }, a[`${key}At`] ?? 0, b[`${key}At`] ?? 0).of;
    } else if (alone) {
      if (key in a) rest[0][key] = x;
      if (key in b) rest[1][key] = y;
    } else result[key] = x === undefined ? y : y === undefined ? x : larger(x, y);
  }
  Object.assign(result, alone ? later(...rest) : null);
  if (Object.keys(gone).length) result.gone = sorted(Object.entries(gone));
  return result as T;
}

/** Holds every time in a record to at most `latest`: a phone whose clock is far ahead would win every time. */
export function heldTo<T>(value: T, latest: number): T {
  if (Array.isArray(value)) return value.map((v) => heldTo(v, latest)) as T;
  if (!isObject(value)) return value;
  let next: Json | null = null;
  for (const [key, v] of Object.entries(value)) {
    const held =
      (key === 'changed' || (key.endsWith('At') && key.slice(0, -2) in value)) && typeof v === 'number'
        ? Math.min(v, latest)
        : key === 'gone' && isObject(v)
          ? Object.fromEntries(Object.entries(v).map(([id, when]) => [id, Math.min(when, latest)]))
          : heldTo(v, latest);
    if (held !== v && plainText(held) !== plainText(v)) next = { ...(next ?? value), [key]: held };
  }
  return (next ?? value) as T;
}
