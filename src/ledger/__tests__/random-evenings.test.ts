import type { RoutineCalendar, RoutineItem } from '@/api/routine';
import type { DaySummary } from '@/api/tracking-summary';
import { makePlan } from '@/features/reminders/plan';
import { DEFAULTS } from '@/features/reminders/settings';
import { creditDay } from '@/features/routine/credit';
import { without, versionOn } from '@/features/routine/versions';
import { addDays, eachDay, weekStart } from '@/features/rhythm/dates';
import { Person } from '@/ledger/__testutils__/person';
import { all, D, join, sync, T } from '../__testutils__/two';
/** Random weeks: the evening asks on the days on which Today will say it is needed. */
jest.mock('@/services/kv-storage', () => ({ createKeyValueStorage: () => ({ getString: () => undefined, set: () => undefined, remove: () => undefined, clear: () => undefined }) }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
let seed = Number(process.env.SEED) || 77; const roll = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
async function evenings(p: Person, id: string, at: string) {
  const routine = (await p.items()) as RoutineItem[]; const today = (await p.day(at)) as DaySummary; const c = await p.calendar(); const [y, m, d] = at.split('-').map(Number); const end = addDays(weekStart(at), 6);
  const excused = (x: string) => c.excused.some((e) => e.startDate <= x && (e.endDate === null || e.endDate >= x));
  const { items } = makePlan({ now: new Date(y!, m! - 1, d!, 14), owner: 'me', place: { latitude: 28.61, longitude: 77.21, timezone: 'Asia/Kolkata' }, config: { id: 'c', calculationMode: 'AUTOMATIC', apiMethod: 'KARACHI', asrMethod: null, fajrAdjustment: 0, zuhrAdjustment: 0, asrAdjustment: 0, maghribAdjustment: 0, ishaAdjustment: 0 } as never, times: null, routine, today, done: [], skipped: [], excused, settings: { ...DEFAULTS, on: true, offered: true } });
  const all = items.filter((i) => i.id.endsWith('/evening') && i.id >= at).map((i) => i.id.slice(0, 10)); const asks = items.filter((i) => i.id.endsWith('/evening') && i.id >= at && JSON.stringify(i).includes('Walk')).map((i) => i.id.slice(0, 10)); void all;
  const item = await p.item(id); const needed: string[] = []; const last = addDays(at, 5) < end ? addDays(at, 5) : end;
  for (const x of eachDay(at, last)) { const k = creditDay(item, x, await p.day(x)); if (k?.planned && !k.kept) needed.push(x); }
  return { asks: asks.filter((x) => x <= last).join(' '), needed: needed.join(' ') };
}
it('C1 random weeks: the evening asks on the days on which Today will', async () => {
  const bad: string[] = [];
  for (let r = 0; r < (Number(process.env.ROUNDS) || 6); r++) {
    const from = seed; const log: string[] = []; const p = await Person.make(T('01'), `r${r}`); const size = () => ({ unit: roll(4) ? 'TIMES' : 'MINUTES', target: 1 + roll(2), ...(roll(4) ? { perWeek: 1 + roll(6) } : roll(2) ? { days: [1, 3, 5] } : null) });
    const id = await p.habit({ name: 'Walk', ...size() }, D('01')); const v = await p.version('TRAVEL', 'Travel'); const o = await p.version('HARD', 'A hard week'); let day = D('01');
    try { for (let n = 0; n < 30; n++) {
      p.at = `${day}T07:00:00Z`; const c = await p.calendar(); const op = roll(9); log.push(`${day} ${op}`); const k = creditDay(await p.item(id), day, await p.day(day));
      if (op < 3 && k) await p.tick(id, day, roll(3) ? k.target : 1);
      else if (op === 3) { const s = addDays(day, roll(3)); await p.turnOn(roll(2) ? v : o, s, addDays(s, roll(5))); }
      else if (op === 4) await p.say(roll(2) ? v : o, id, roll(3) ? { as: 'OWN', ...size() } : { as: 'OUT' }, day);
      else if (op === 5) { const e = c.excused.find((x) => x.endDate === null); if (e) await p.send('PUT', `/routine/excused/${e.id}`, { endDate: addDays(day, roll(4)) }); else await p.send<RoutineCalendar>('POST', '/routine/excused', { startDate: day }); }
      else if (op === 6) { const s = c.switches.find((x) => x.startDate <= day && x.endDate >= day); if (s) await p.send('PUT', `/routine/switches/${s.id}`, { endDate: addDays(day, roll(3) - 1) }); }
      else if (op === 7) await p.send('PUT', `/routine/items/${id}/plan`, { from: addDays(day, k && k.amount > 0 ? 1 : 0), ...size() });
      const e = await evenings(p, id, day); expect(e.asks).toBe(e.needed); if (roll(2)) day = addDays(day, 1);
    } } catch (e) { bad.push(`seed ${from} ${(e as Error).message.replace(/\u001b\[\d+m/g, '').slice(0, 300)} ${log.slice(-10).join(', ')}`); }
  }
  if (bad.length) throw new Error(`${bad.length}\n${bad.slice(0, 4).join('\n')}`);
}, 300_000);
it('C2 Travel from 8 to 12 here and from 13 to 20 there: "The day after, ... is back" is true', async () => {
  const a = await Person.make(T('07')); const v = await a.version('TRAVEL', 'Travel'); const b = await Person.make(T('07', '10'), 'b'); join(b, all(a)); await a.turnOn(v, D('08'), D('12')); await b.turnOn(v, D('13'), D('20')); sync(a, b);
  const c = await a.calendar(); const row = c.switches.find((s) => s.endDate === D('12'))!; await a.send('PUT', `/routine/switches/${row.id}`, { endDate: D('12') });
  expect(without(c, row, D('13'))).toBe(versionOn(await a.calendar(), D('13'))?.version.name ?? null);
});
