import type { RoutineCalendar } from '@/api/routine';
import { spanOn } from '@/features/routine/credit';
import { addDays, eachDay } from '@/features/rhythm/dates';
import { plainText, merged } from '@/ledger/merge';
import { settle } from '@/ledger/settle';
import { Person } from '@/ledger/__testutils__/person';
jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
const START = '2027-02-03';
const all = (p: Person) => new Map(p.ledger.names().map((n) => [n, JSON.parse(JSON.stringify(p.ledger.record(n)!)) as object]));
const join = (to: Person, from: Map<string, object>) => { for (const [n, r] of from) to.ledger.receive(n, to.ledger.record(n) ? merged(to.ledger.record(n)!, r) : r); settle(to.ledger, []); };
let seed = Number(process.env.SEED) || 11;
const roll = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
const plans = async (p: Person, id: string, to: string) => { const i = await p.item(id); return eachDay(START, to).map((d) => { const s = spanOn(i, d); if (!s) return `${d} out`; const { startDate: _a, endDate: _b, versionId: _c, excused: _e, ...r } = s; return `${d} ${plainText(r)}`; }); };
async function step(p: Person, day: string, habits: string[], versions: string[], log: string[]) {
  const c = await p.calendar(); const live = versions.filter((v) => c.versions.some((x) => x.id === v)); const v = live[roll(live.length || 1)]; const h = habits[roll(habits.length)]!;
  const future = c.switches.filter((s) => s.startDate > day); const cur = c.switches.filter((s) => s.startDate <= day && s.endDate! >= day);
  const op = roll(12); log.push(`${p.name} ${day} op${op}`);
  if (op === 0 && v) { const s = addDays(day, roll(6)); await p.turnOn(v, s, addDays(s, roll(9))); }
  else if (op === 1 && v) await p.say(v, h, [{ as: 'OUT' }, { as: 'SAME' }, { as: 'OWN', unit: 'TIMES', target: 1 + roll(3), perWeek: 1 + roll(6) }][roll(3)]!, addDays(day, roll(2)));
  else if (op === 2 && future.length) { const s = addDays(day, roll(5)); await p.send('PUT', `/routine/switches/${future[roll(future.length)]!.id}`, { startDate: s, endDate: addDays(s, roll(6)) }); }
  else if (op === 3 && cur.length) await p.send('PUT', `/routine/switches/${cur[roll(cur.length)]!.id}`, { endDate: addDays(day, roll(9) - 1) });
  else if (op === 4 && future.length) { const f = future[0]!; await p.send('PUT', `/routine/switches/${f.id}`, { endDate: addDays(f.startDate, -1) }); }
  else if (op === 5 && v && roll(4) === 0) await p.send('DELETE', `/routine/versions/${v}`, { from: day });
  else if (op === 6) { const o = c.excused.find((e) => e.endDate === null); if (o) await p.send('PUT', `/routine/excused/${o.id}`, { endDate: addDays(day, roll(3) - 1) }); else await p.send('POST', '/routine/excused', { startDate: addDays(day, -roll(4)) }); }
  else if (op === 7 && c.excused.length) { const e = c.excused[roll(c.excused.length)]!; await p.send('PUT', `/routine/excused/${e.id}`, { endDate: addDays(e.startDate, -1) }); if (roll(2)) { await p.send('PUT', `/routine/excused/${e.id}`, { endDate: e.endDate }); expect((await p.calendar()).excused.find((x) => x.id === e.id)).toEqual(e); } }
  else if (op === 8) await p.send('PUT', `/routine/items/${h}/plan`, { from: addDays(day, roll(2)), unit: 'TIMES', target: 1 + roll(3) });
  else if (op === 9) await p.send('POST', `/routine/items/${h}/${roll(2) ? 'pause' : 'resume'}`, { from: day });
}
/** As it is, and the days from before they were on side by side: those are kept, and counted as they were. */
describe.each([['side by side', false], ['before', true]])('%s', (_name, before) => {
beforeAll(() => { Person.before = before; });
it('one device: no past day changes its size', async () => {
  for (let r = 0; r < (Number(process.env.ROUNDS) || 12); r++) {
    const p = await Person.make(`${START}T09:00:00Z`, `r${r}`); const habits = [await p.habit({ unit: 'TIMES' }, START), await p.habit({ unit: 'TIMES', target: 1, perWeek: 3 }, START)];
    const versions = [await p.version(), await p.version('TRAVEL', 'Travel')]; let day = START; const log: string[] = []; let was: string[][] = [[], []];
    for (let n = 0; n < 30; n++) {
      p.at = `${day}T09:00:00Z`; await step(p, day, habits, versions, log);
      const now = await Promise.all(habits.map((h) => plans(p, h, addDays(day, -1))));
      now.forEach((x, i) => { try { expect(x.slice(0, was[i]!.length)).toEqual(was[i]); } catch (e) { console.log(r, log.slice(-6).join('\n')); throw e; } });
      day = addDays(day, roll(3)); was = await Promise.all(habits.map((h) => plans(p, h, addDays(day, -1))));
    }
  }
}, 100_000);
it('two devices: the same whichever merges first', async () => {
  for (let r = 0; r < (Number(process.env.ROUNDS) || 12); r++) {
    const a = await Person.make(`${START}T09:00:00Z`, `a${r}`); const habits = [await a.habit({ unit: 'TIMES' }, START), await a.habit({ unit: 'TIMES', target: 1, perWeek: 3 }, START)];
    const versions = [await a.version(), await a.version('TRAVEL', 'Travel')]; await a.turnOn(versions[0]!, START, START); const x0 = (await a.send<RoutineCalendar>('POST', '/routine/excused', { startDate: START })).excused[0]!; await a.send('PUT', `/routine/excused/${x0.id}`, { endDate: START }); const b = await Person.make(`${START}T09:00:00Z`, `b${r}`); join(b, all(a)); let day = START; const log: string[] = [];
    for (let n = 0; n < 24; n++) {
      const p = roll(2) ? a : b; p.at = `${day}T${roll(2) ? '09' : '15'}:00:00Z`; await step(p, day, habits, versions, log);
      if (process.env.TRACE) console.log(log.slice(-1)[0]); if (n % 6 === 5) { const [x, y] = [all(a), all(b)]; join(a, y); join(b, x); a.at = b.at = `${day}T20:00:00Z`; try { expect(await b.calendar()).toEqual(await a.calendar()); expect(await b.items()).toEqual(await a.items()); expect(plainText([...all(b)].sort())).toBe(plainText([...all(a)].sort())); } catch (e) { console.log(r, log.join('\n')); throw e; } }
      day = addDays(day, roll(2));
    }
  }
}, 100_000);
it('Undo in the app of taking out something only in Ramadan', async () => {
  const p = await Person.make('2027-02-08T09:00:00Z'); const v = await p.version(); await p.turnOn(v, '2027-02-08', '2027-02-12'); const t = await p.habit({ name: 'Tarawih', unit: 'TIMES', target: 1, onlyIn: v }, '2027-02-08'); p.at = '2027-02-09T09:00:00Z';
  const f = '2027-02-09', to = '2027-02-10';
  await p.send('POST', `/routine/items/${t}/archive`, { from: f }); await p.send('POST', `/routine/items/${t}/unarchive`, { from: to }); await p.send('POST', `/routine/items/${t}/pause`, { from: to }); await p.say(v, t, { as: 'OWN', unit: 'TIMES', target: 1 }, f);
  const i = await p.item(t); expect(eachDay('2027-02-08', '2027-02-14').map((d) => (spanOn(i, d) ? 1 : 0)).join('')).toBe('1111100'); expect(i.onlyIn).toBe(v);
});
});
