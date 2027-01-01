import '@/smoke/__testutils__/mocks';
import { arrangementOf, sequenceOf, step } from '@/features/routine/order';
import type { HabitRecord } from '@/ledger/record';
import { Person } from '../__testutils__/person';
import { D, sync, T, text } from '../__testutils__/two';

/** The order of the day on two devices: it is one thing, so the later one's holds whole and the two are never mixed. */
jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });

async function day(p: Person) {
  const all = await p.items();
  const name = new Map(all.map((i) => [i.id, i.name]));
  return sequenceOf(all.filter((i) => !i.archivedAt)).map((k) => name.get(k) ?? k).join(' ');
}
/** Moves one so many places, as the Routine page does it. */
async function move(p: Person, name: string, by: number) {
  const all = await p.items();
  const id = all.find((i) => i.name === name)!.id;
  let next = sequenceOf(all);
  for (let n = Math.abs(by); n > 0; n -= 1) next = [...step(next, id, by < 0 ? -1 : 1)];
  await p.send('PUT', '/routine/order', arrangementOf(next, all));
}
async function two() {
  const a = await Person.make(T('01'), 'a');
  const b = await Person.make(T('01'), 'b');
  for (const name of ['Walk', 'Read', 'Rest']) await a.habit({ name }, D('01'));
  sync(a, b);
  return { a, b };
}

it('is on the other device too, and on every day after', async () => {
  const { a, b } = await two();
  expect(await day(a)).toBe('FAJR Walk ZUHR Read ASR Rest MAGHRIB ISHA');
  a.at = T('02');
  await move(a, 'Walk', 5);
  sync(a, b);
  expect([await day(a), await day(b)]).toEqual(Array(2).fill('FAJR ZUHR Read ASR Rest MAGHRIB Walk ISHA'));
  b.at = T('09');
  expect(await day(b)).toBe('FAJR ZUHR Read ASR Rest MAGHRIB Walk ISHA');
});

it('put in order on both without having seen each other: the later order, whole', async () => {
  const { a, b } = await two();
  a.at = T('02', '09');
  await move(a, 'Walk', 3);
  await move(a, 'Rest', -4);
  b.at = T('02', '10');
  await move(b, 'Read', 1);
  const later = await day(b);
  sync(a, b);
  expect([await day(a), await day(b)]).toEqual([later, later]);
  expect(text(a)).toBe(text(b));
});

it('one added meanwhile on the other device keeps a place of its own, and what else changed stays', async () => {
  const { a, b } = await two();
  a.at = T('02', '09');
  await a.habit({ name: 'Call', part: 'EVENING' }, D('02'));
  const read = (await a.items()).find((i) => i.name === 'Read')!;
  await a.send('PUT', `/routine/items/${read.id}`, { name: 'Read more' });
  b.at = T('02', '10');
  await move(b, 'Walk', 1);
  sync(a, b);
  expect([await day(a), await day(b)]).toEqual(Array(2).fill('FAJR ZUHR Walk Read more ASR Rest MAGHRIB Call ISHA'));
});

it('an app that knows only the order, and not the places, leaves the places alone', async () => {
  const { a, b } = await two();
  a.at = T('02');
  await move(a, 'Walk', 5);
  sync(a, b);
  b.at = T('03');
  await b.send('PUT', '/routine/order', { ids: (await b.items()).map((i) => i.id).reverse() });
  sync(a, b);
  expect([await day(a), await day(b)]).toEqual(Array(2).fill('FAJR ZUHR Read ASR Rest MAGHRIB Walk ISHA'));
});

it('is written with one moment for all, and refuses a place it doesn’t know', async () => {
  const { a } = await two();
  a.at = T('02');
  await move(a, 'Walk', 1);
  const kept = a.ledger.habits.values() as HabitRecord[];
  expect(new Set(kept.flatMap((h) => [h.orderAt, h.spotAt])).size).toBe(1);
  await expect(a.send('PUT', '/routine/order', { ids: [kept[0]!.id], spots: { [kept[0]!.id]: 'NOON' } })).rejects.toThrow();
});
