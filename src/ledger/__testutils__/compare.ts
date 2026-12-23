/**
 * Holds the old server's answer and this app's against each other. Built-in
 * items have a key here and had an id there, so ids are paired up on the way.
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
