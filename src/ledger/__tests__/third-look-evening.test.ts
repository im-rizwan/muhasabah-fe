import type { RoutineCalendar, RoutineItem } from '@/api/routine';
import type { DaySummary } from '@/api/tracking-summary';
import { makePlan } from '@/features/reminders/plan';
import { DEFAULTS } from '@/features/reminders/settings';
import { creditDay } from '@/features/routine/credit';
import { othersOn } from '@/features/routine/versions';
import { Person } from '@/ledger/__testutils__/person';
import { eachDay } from '@/features/rhythm/dates';
import { all, D, join, OWN, sizes, sync, T } from '../__testutils__/two';
/** The days from before they were on side by side: kept, and counted as they were. */
Person.before = true;
/** The evening asks on the days on which Today would say it is needed. */
jest.mock('@/services/kv-storage', () => ({ createKeyValueStorage: () => ({ getString: () => undefined, set: () => undefined, remove: () => undefined, clear: () => undefined }) }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask', 'hrtime', 'performance'] });
const gym = { name: 'Walk', unit: 'TIMES', target: 1, perWeek: 3 };
/** The evenings that ask after it, seen on a day, against what Today will say on each of those days when nothing more is done. */
async function evenings(p: Person, id: string, at: string) {
  const routine = (await p.items()) as RoutineItem[]; const today = (await p.day(D(at))) as DaySummary; const c = await p.calendar(); const [y, m, d] = D(at).split('-').map(Number);
  const excused = (x: string) => c.excused.some((e) => e.startDate <= x && (e.endDate === null || e.endDate >= x));
  const { items } = makePlan({ now: new Date(y!, m! - 1, d!, 14), owner: 'me', place: { latitude: 28.61, longitude: 77.21, timezone: 'Asia/Kolkata' }, config: { id: 'c', calculationMode: 'AUTOMATIC', apiMethod: 'KARACHI', asrMethod: null, fajrAdjustment: 0, zuhrAdjustment: 0, asrAdjustment: 0, maghribAdjustment: 0, ishaAdjustment: 0 } as never, times: null, routine, today, done: [], skipped: [], excused, settings: { ...DEFAULTS, on: true, offered: true } });
  const asks = items.filter((i) => i.id.endsWith('/evening') && i.id >= D(at) && JSON.stringify(i).includes('Walk')).map((i) => i.id.slice(8, 10));
  const last = asks[asks.length - 1] ?? at; const item = await p.item(id); const needed: string[] = [];
  for (const x of eachDay(D(at), D(last > '14' ? last : '14'))) { const k = creditDay(item, x, await p.day(x)); if (k?.planned && !k.kept) needed.push(x.slice(8)); }
  const week = (x: string[]) => x.filter((d) => d <= '14').join(' '); return { asks: week(asks), needed: week(needed) };
}
it('M1 three a week, all done by Wednesday, Thursday excused as the last day: Sunday evening', async () => {
  const p = await Person.make(T('08')); const id = await p.habit(gym, D('08')); for (const d of ['08', '09', '10']) { p.at = T(d); await p.tick(id, D(d)); } p.at = T('11');
  const x = (await p.send<RoutineCalendar>('POST', '/routine/excused', { startDate: D('11') })).excused[0]!; await p.send('PUT', `/routine/excused/${x.id}`, { endDate: D('11') });
  const e = await evenings(p, id, '11'); expect(e.asks).toBe(e.needed);
});
it('M2 the same with Travel, that leaves it out, on Thursday only', async () => {
  const p = await Person.make(T('08')); const id = await p.habit(gym, D('08')); for (const d of ['08', '09', '10']) { p.at = T(d); await p.tick(id, D(d)); } p.at = T('11');
  const v = await p.version('TRAVEL', 'Travel'); await p.say(v, id, { as: 'OUT' }, D('11')); await p.turnOn(v, D('11'), D('11'));
  const e = await evenings(p, id, '11'); expect(e.asks).toBe(e.needed);
});
it('M3 plain', async () => { const p = await Person.make(T('08')); const id = await p.habit(gym, D('08')); await p.tick(id, D('08')); p.at = T('10'); const e = await evenings(p, id, '10'); expect(e.asks).toBe(e.needed); });
it('M5 every day in a version until Thursday and done, so many times a week from Friday', async () => {
  const p = await Person.make(T('08')); const id = await p.habit(gym, D('08')); const v = await p.version('TRAVEL', 'Travel'); await p.say(v, id, { as: 'OWN', unit: 'TIMES', target: 1 }, D('08')); await p.turnOn(v, D('08'), D('11'));
  for (const d of ['08', '09', '10', '11']) { p.at = T(d); await p.tick(id, D(d)); }
  const e = await evenings(p, id, '11'); expect(e.asks).toBe(e.needed);
});
it('R3b its other half was turned on elsewhere, and only then the first is removed here', async () => {
  const a = await Person.make(T('03')); const read = await a.habit({}, D('01')); const b = await Person.make(T('03', '10'), 'b'); join(b, all(a));
  const x = await a.version(); const y = await b.version(); await b.say(y, read, OWN(20), D('03')); join(a, all(b)); // a knows b's Ramadan became its own; b not yet
  b.at = T('04'); await b.turnOn(y, D('04'), D('28')); a.at = T('05'); await a.send('DELETE', `/routine/versions/${x}`, { from: D('05') }); sync(a, b); a.at = T('06');
  const c = await a.calendar();
  expect({ shown: othersOn(c, D('10'))[0]?.version.name ?? 'none', size: await sizes(a, read, '10', '10'), listed: c.versions.length }).toEqual({ shown: 'none', size: '5', listed: 0 });
});
