import type { Goal } from '@/api/routine';
import { Person } from '@/ledger/__testutils__/person';
import { all, D, join, page, sync, text, T } from '@/ledger/__testutils__/two';
/** The days from before they were on side by side: kept, and counted as they were. */
Person.before = true;
/** What a day asks is settled once, when a version changes after something was done on it, and never flips back and forth that day. */
jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
const goal = async (p: Person, id: string, kind = 'REACH', target = 100) => (await p.send<Goal>('POST', '/routine/goals', { kind, title: 'x', itemIds: [id], target, startDate: D('01') })).id;
const value = async (p: Person, g: string) => (await p.goals()).find((x) => x.id === g)!.value;
const read = async (p: Person, d: string, versesCount: number) => (await p.send<{ id: string }>('POST', '/tracking/quran', { date: D(d), surahNumber: 2, versesCount, quranActivityTypeId: 'RECITATION' })).id;
const unread = (p: Person, id: string) => p.send('DELETE', `/tracking/quran/${id}`);
const V = (target: number) => ({ as: 'OWN', unit: 'VERSES', target });
const MIN = { as: 'OWN', unit: 'MINUTES', target: 10 };
const set = (p: Person, id: string, d: string, body: object) => p.send('PUT', `/routine/items/${id}/days/${D(d)}`, body);
const off = async (p: Person, v: string, d: string) => p.send('PUT', `/routine/switches/${(await p.calendar()).switches.find((s) => s.versionId === v)!.id}`, { endDate: D(d) });
const see = async (p: Person, h: string, d = '08') => { const c = await page(p, h, d); return c ? `${c.amount}/${c.target} ${c.span.unit}${c.kept ? ' done' : ''}${c.span.excused ? ' ex' : ''}` : 'out'; };
const setUp = async (usual = 5) => { const p = await Person.make(T('08')); const h = await p.habit({ kind: 'QURAN', name: 'Quran', unit: 'VERSES', target: usual }, D('01')); const g = await goal(p, h); const k = await goal(p, h, 'KEEP', 10); const r = await p.version(); await p.say(r, h, V(20), D('08')); const t = await p.version('TRAVEL', 'Travel'); await p.say(t, h, MIN, D('08')); return { p, h, g, k, r, t }; };

it('F1 5 read, Ramadan 20 on, the log deleted (0/5), 3 read, 2 read', async () => {
  const { p, h, r } = await setUp(); const l = await read(p, '08', 5); await p.turnOn(r, D('08'), D('20')); const s = [await see(p, h)];
  await unread(p, l); s.push(await see(p, h)); await read(p, '08', 3); s.push(await see(p, h)); await read(p, '08', 2); s.push(await see(p, h));
  expect(s).toEqual(['5/5 VERSES done', '0/5 VERSES', '3/5 VERSES', '5/5 VERSES done']);
});
it('F2 3 read and 2 ticked, Ramadan 20 on, the 2 unticked (3/5), 2 read', async () => {
  const { p, h, r } = await setUp(); await read(p, '08', 3); await set(p, h, '08', { amount: 2 }); await p.turnOn(r, D('08'), D('20')); const s = [await see(p, h)];
  await set(p, h, '08', { amount: 0 }); s.push(await see(p, h)); await read(p, '08', 2); s.push(await see(p, h));
  expect(s).toEqual(['5/5 VERSES done', '3/5 VERSES', '5/5 VERSES done']);
});
it('F3 5 ticked, Ramadan 20 on, ticked down to 4 (4/5), 1 read', async () => {
  const { p, h, r } = await setUp(); await set(p, h, '08', { amount: 5 }); await p.turnOn(r, D('08'), D('20')); await set(p, h, '08', { amount: 4 }); const s = [await see(p, h)];
  await read(p, '08', 1); s.push(await see(p, h)); expect(s).toEqual(['4/5 VERSES', '5/5 VERSES done']);
});
it('F4 no untick: Ramadan of 5 on, 3 ticked, Ramadan ended (usual 20), 2 read', async () => {
  const { p, h, r } = await setUp(20); await p.say(r, h, V(5), D('08')); await p.turnOn(r, D('08'), D('20')); await set(p, h, '08', { amount: 3 }); await off(p, r, '07'); const s = [await see(p, h)];
  await read(p, '08', 2); s.push(await see(p, h)); expect(s).toEqual(['3/20 VERSES', '5/20 VERSES']);
});
it('F4b no untick: 3 ticked of 5, Ramadan 20 on, 2 read', async () => {
  const { p, h, r } = await setUp(); await set(p, h, '08', { amount: 3 }); await p.turnOn(r, D('08'), D('20')); const s = [await see(p, h)];
  await read(p, '08', 2); s.push(await see(p, h)); expect(s).toEqual(['3/20 VERSES', '5/20 VERSES']);
});
it('F4c no tick: 3 read of 5, Ramadan 20 on, 2 read', async () => {
  const { p, h, r } = await setUp(); await read(p, '08', 3); await p.turnOn(r, D('08'), D('20')); await read(p, '08', 2); expect(await see(p, h)).toBe('5/20 VERSES');
});
it('F5 5 read, Travel in minutes on, the log deleted, 3 read again', async () => {
  const { p, h, t } = await setUp(); const l = await read(p, '08', 5); await p.turnOn(t, D('08'), D('20')); await unread(p, l); const s = [await see(p, h)]; await set(p, h, '08', { amount: 10 }); s.push(await see(p, h)); await read(p, '08', 5); s.push(await see(p, h)); await set(p, h, '08', { amount: 0 }); s.push(await see(p, h));
  expect(s).toEqual(['0/5 VERSES', '10/5 VERSES done', '15/5 VERSES done', '5/5 VERSES done']);
});
it('F6 the version changes its own size: 20 on, 5/5 held, then 8, then 5 read on', async () => {
  const { p, h, r, k } = await setUp(); await set(p, h, '08', { amount: 5 }); await p.turnOn(r, D('08'), D('20')); await p.say(r, h, V(8), D('08')); const s = [await see(p, h)]; await p.say(r, h, V(3), D('08')); s.push(await see(p, h)); await p.say(r, h, V(20), D('08')); s.push(await see(p, h)); await set(p, h, '08', { amount: 2 }); s.push(await see(p, h)); await set(p, h, '08', { amount: 5 }); s.push(await see(p, h));
  expect(s).toEqual(['5/5 VERSES done', '5/3 VERSES done', '5/3 VERSES done', '2/3 VERSES', '5/3 VERSES done']); expect(await value(p, k)).toBe(1);
});
it('F7 a held day unticked and Undo (the page sends the 5 again)', async () => {
  const { p, h, r } = await setUp(); await set(p, h, '08', { amount: 5 }); await p.turnOn(r, D('08'), D('20')); const was = await see(p, h); await set(p, h, '08', { amount: 0 }); await set(p, h, '08', { amount: 5 }); expect(await see(p, h)).toBe(was);
});
it('F8 left out: 5 ticked, Travel leaves it out, down to 2, 0, then 5 again', async () => {
  const { p, h, t, g } = await setUp(); await p.say(t, h, { as: 'OUT' }, D('08')); await set(p, h, '08', { amount: 5 }); await p.turnOn(t, D('08'), D('20')); const s = [await see(p, h)];
  for (const amount of [2, 0, 5]) { await set(p, h, '08', { amount }); s.push(await see(p, h)); } expect(s).toEqual(['5/5 VERSES done ex', '2/5 VERSES ex', 'out', '5/5 VERSES done ex']); expect(await value(p, g)).toBe(5);
});
it('F9 a past held day edited a week later, the version gone', async () => {
  const { p, h, r, g } = await setUp(); await set(p, h, '08', { amount: 5 }); await p.turnOn(r, D('08'), D('20')); p.at = T('10'); await p.send('DELETE', `/routine/versions/${r}`, { from: D('10') }); await set(p, h, '09', { amount: 5 }); p.at = T('17'); const s = [await see(p, h), await see(p, h, '09')];
  await set(p, h, '08', { amount: 7 }); s.push(await see(p, h)); await set(p, h, '08', { amount: 4 }); s.push(await see(p, h)); await set(p, h, '08', { amount: 5 }); s.push(await see(p, h)); await set(p, h, '08', { amount: 20 }); s.push(await see(p, h));
  expect(s).toEqual(['5/5 VERSES done', '5/20 VERSES', '7/5 VERSES done', '4/5 VERSES', '5/5 VERSES done', '20/5 VERSES done']); expect(await value(p, g)).toBe(25);
});
it('F11 held on A, unticked and counted up on B (offline), every order', async () => {
  for (const later of [true, false]) { const { p: a, h, r } = await setUp(); const b = await Person.make(T('08'), 'b'); await set(a, h, '08', { amount: 5 }); join(b, all(a)); a.at = T('08', later ? '10' : '14'); await a.turnOn(r, D('08'), D('20')); b.at = T('08', '12'); await set(b, h, '08', { amount: 0 }); await set(b, h, '08', { amount: 3 });
    sync(a, b); expect(text(a)).toBe(text(b)); expect(await see(a, h)).toBe('3/5 VERSES'); a.at = T('08', '15'); await set(a, h, '08', { amount: 6 }); sync(b, a); sync(a, b); expect(text(a)).toBe(text(b)); expect([await see(a, h), await see(b, h)]).toEqual(['6/5 VERSES done', '6/5 VERSES done']); }
});
it('F12 plan changed from today after Travel came and went', async () => {
  const run = async (travel: boolean) => { const { p, h, t } = await setUp(); await set(p, h, '08', { amount: 5 }); if (travel) { await p.turnOn(t, D('08'), D('20')); await off(p, t, '07'); } await p.send('PUT', `/routine/items/${h}/plan`, { unit: 'VERSES', target: 8, from: D('08') }); return see(p, h); };
  expect(await run(true)).toBe(await run(false));
});
it('F13 two devices: both tick a held day, clocks apart', async () => {
  const { p: a, h, r, t } = await setUp(); const b = await Person.make(T('08'), 'b'); await set(a, h, '08', { amount: 5 }); await a.turnOn(r, D('08'), D('20')); join(b, all(a)); b.at = T('08', '07'); await set(b, h, '08', { amount: 0 }); a.at = T('08', '11'); await set(a, h, '08', { amount: 6 }); await a.turnOn(t, D('08'), D('09')); sync(a, b); sync(a, b); expect(text(a)).toBe(text(b)); expect(await see(a, h)).toBe('6/5 VERSES done'); b.at = T('08', '06'); await set(b, h, '08', { amount: 0 }); sync(a, b); expect([await see(a, h), await see(b, h)]).toEqual(['0/5 VERSES', '0/5 VERSES']); await set(b, h, '08', { amount: 10 }); sync(a, b); expect([await see(a, h), await see(b, h)]).toEqual(['10/5 VERSES done', '10/5 VERSES done']);
});
