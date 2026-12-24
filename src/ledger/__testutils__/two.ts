/** Two devices without a server between them, for the tests that look at a routine day by day. */
import { creditDay, spanOn } from '@/features/routine/credit';
import { eachDay } from '@/features/rhythm/dates';
import { merged, plainText } from '@/ledger/merge';
import { settle } from '@/ledger/settle';
import { Person } from '@/ledger/__testutils__/person';
export const T = (d: string, h = '09') => `2027-02-${d}T${h}:00:00.000Z`;
export const D = (d: string) => `2027-02-${d}`;
export const OWN = (target: number, more = {}) => ({ as: 'OWN', unit: 'PAGES', target, ...more });
export const all = (p: Person) => new Map(p.ledger.names().map((n) => [n, JSON.parse(JSON.stringify(p.ledger.record(n)!)) as object]));
export const join = (to: Person, from: Map<string, object>) => { for (const [n, r] of from) to.ledger.receive(n, to.ledger.record(n) ? merged(to.ledger.record(n)!, r) : r); settle(to.ledger, [...from.keys()].filter((n) => n.startsWith('day/')).map((n) => n.slice(4))); };
export const sync = (a: Person, b: Person) => { const [x, y] = [all(a), all(b)]; join(a, y); join(b, x); };
export const text = (p: Person) => plainText([...all(p)].sort(([m], [n]) => (m < n ? -1 : 1)));
export const sizes = async (p: Person, id: string, a: string, b: string) => { const i = await p.item(id); return eachDay(D(a), D(b)).map((d) => { const s = spanOn(i, d); return s ? (s.excused ? 'ex' : s.target) : 'out'; }).join(' '); };
export const page = async (p: Person, id: string, d: string) => creditDay(await p.item(id), D(d), await p.day(D(d)));
