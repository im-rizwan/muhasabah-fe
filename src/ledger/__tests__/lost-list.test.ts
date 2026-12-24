import type { RoutineCalendar } from '@/api/routine';
import { merged } from '@/ledger/merge';
import { settle } from '@/ledger/settle';
import { Person } from '@/ledger/__testutils__/person';
jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
const all = (p: Person) => new Map(p.ledger.names().map((n) => [n, JSON.parse(JSON.stringify(p.ledger.record(n)!)) as object]));
const join = (to: Person, from: Map<string, object>) => { for (const [n, r] of from) to.ledger.receive(n, to.ledger.record(n) ? merged(to.ledger.record(n)!, r) : r); settle(to.ledger, []); };
const two = async () => { const a = await Person.make('2027-02-08T09:00:00Z'); const v = await a.version(); const b = await Person.make('2027-02-08T10:00:00Z', 'b'); join(b, all(a)); return { a, b, v }; };
it('G1 a version changed on both devices: excused days can still be started', async () => {
  const { a, b, v } = await two();
  await a.turnOn(v, '2027-02-08', '2027-02-20'); await b.turnOn(v, '2027-02-09', '2027-02-20'); join(a, all(b));
  await expect(a.send<RoutineCalendar>('POST', '/routine/excused', { startDate: '2027-02-08' })).resolves.toBeTruthy();
});
it('G2 excused days begun on both: a version can still be turned on, changed and removed', async () => {
  const { a, b, v } = await two();
  await a.send('POST', '/routine/excused', { startDate: '2027-02-08' }); await b.send('POST', '/routine/excused', { startDate: '2027-02-07' }); join(a, all(b));
  const read = await a.habit({}, '2027-02-08'); const failed: string[] = [];
  for (const [n, f] of [['on', () => a.turnOn(v, '2027-02-08', '2027-02-20')], ['size', () => a.say(v, read, { as: 'OUT' }, '2027-02-08')], ['remove', () => a.send('DELETE', `/routine/versions/${v}`, { from: '2027-02-08' })]] as const) await f().catch((e: Error) => failed.push(`${n}: ${e.message}`));
  expect(failed).toEqual([]);
});
