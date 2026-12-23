import type { RoutineCalendar } from '@/api/routine';
import { Person } from '@/ledger/__testutils__/person';
import { spanOn } from '@/features/routine/credit';
import { D, OWN, page, sizes, T } from '../__testutils__/two';
/** Undo, and records of the older app. */
jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
it('G1 done on the only day of a version, brought back into the usual routine, its size changed later', async () => {
  const p = await Person.make(T('08')); const v = await p.version(); await p.turnOn(v, D('10'), D('20')); p.at = T('10'); const id = await p.habit({ target: 2, onlyIn: v }, D('10')); await p.tick(id, D('10'), 2);
  await p.send('DELETE', `/routine/versions/${v}`, { from: D('10') }); p.at = T('12'); await p.send('POST', `/routine/items/${id}/unarchive`, { from: D('12') });
  const was = (await page(p, id, '10'))?.kept; p.at = T('15'); await p.send('PUT', `/routine/items/${id}/plan`, { from: D('15'), unit: 'PAGES', target: 10 });
  expect({ was, now: (await page(p, id, '10'))?.kept }).toEqual({ was: true, now: true });
});
it('G2 changed in the version that is on and Undo, as the page sends it', async () => {
  const p = await Person.make(T('08')); const read = await p.habit({}, D('01')); const v = await p.version(); await p.say(v, read, OWN(20), D('08')); await p.turnOn(v, D('08'), D('20')); p.at = T('10'); await p.say(v, read, OWN(12), D('10'));
  p.at = T('12'); const was = await sizes(p, read, '01', '22');
  for (const from of ['12', '13']) for (const [b, u] of [[{ as: 'OUT' }, OWN(12)], [{ as: 'SAME' }, OWN(12)], [OWN(3), OWN(12)]]) { await p.say(v, read, b!, D(from)); await p.say(v, read, u!, D(from)); expect(await sizes(p, read, '01', '22')).toBe(was); }
});
it('G3 only in Ramadan and ticked today, taken out, Undo as the page sends it', async () => {
  const p = await Person.make(T('08')); const v = await p.version(); await p.turnOn(v, D('08'), D('12')); const t = await p.habit({ target: 2, onlyIn: v }, D('08')); p.at = T('09'); await p.tick(t, D('09'), 2); const was = await sizes(p, t, '08', '14');
  await p.send('POST', `/routine/items/${t}/archive`, { from: D('10') }); await p.send('POST', `/routine/items/${t}/unarchive`, { from: D('10') }); await p.send('POST', `/routine/items/${t}/pause`, { from: D('10') }); await p.say(v, t, OWN(2), D('10'));
  expect(await sizes(p, t, '08', '14')).toBe(was); expect(spanOn(await p.item(t), D('09'))).toBeTruthy();
});
it('G4 records of the older app and empty ones: nothing crashes', async () => {
  for (const c of [{}, { switches: [] }, { excused: [] }, { switches: [{ id: 'cgone12345', at: 1, changed: 1, version: 'cnobody1234', start: D('01'), end: D('28') }] }]) {
    const p = await Person.make(T('08')); const read = await p.habit({}, D('01')); p.ledger.receive('calendar/me', c); p.ledger.receive('version/cold1234567', { id: 'cold1234567', kind: 'TRAVEL', name: 'Travel', at: 5, changed: 6, dropped: 6, items: [] });
    await p.items(); await p.calendar(); await p.goals(); await p.day(D('08')); await p.insights(D('01'), D('08'), D('08')); const v = await p.version('TRAVEL', 'Travel'); await p.turnOn(v, D('08'), D('09')); await p.say(v, read, { as: 'OUT' }, D('08'));
    await p.send<RoutineCalendar>('POST', '/routine/excused', { startDate: D('08') }); await p.send('DELETE', `/routine/versions/${v}`, { from: D('08') });
  }
});
