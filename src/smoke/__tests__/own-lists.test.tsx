import '../__testutils__/mocks';
import { act, fireEvent, screen } from '@testing-library/react-native';
import type { OwnEntry, OwnItem, OwnList } from '@/api/own';
import { useToastStore } from '@/components/ui/Toast';
import { openApp, press, settle, tearDown, useSmokeClock } from '../__testutils__/app';
import { phone } from '../__testutils__/phone';

/** Lists of the person's own, press by press, on the real screens with the counting that is on the phone behind them. */
jest.setTimeout(60_000);
beforeEach(useSmokeClock);
afterEach(async () => {
  await tearDown();
  jest.useRealTimers();
});
const NOW = new Date(2026, 11, 14, 14, 0);
const ALL = [0, 1, 2, 3, 4, 5, 6];
const button = (name: string | RegExp) => screen.findByRole('button', { name });
const last = async (name: string | RegExp) => (await screen.findAllByRole('button', { name })).at(-1)!;
const toast = () => (useToastStore.getState() as unknown as { current?: { message: string; onAction?: () => void } }).current;
type Phone = Awaited<ReturnType<typeof phone>>;
const lists = (p: Phone) => p.send<OwnList[]>('GET', '/own/lists');
async function medicines(p: Phone, more: object = {}) {
  const list = (await p.send<OwnList>('POST', '/own/lists', { name: 'Medicines', icon: 'health', place: 'health' })).id;
  const item = (await p.send<OwnItem>('POST', `/own/lists/${list}/items`, { name: 'Tablet', kind: 'DONE', when: { days: ALL }, ...more })).id;
  return { list, item, log: (date: string, body: object = {}) => p.send<OwnEntry>('POST', '/own/entries', { itemId: item, date, ...body }) };
}

it('a list and the first things in it are made from nothing, and show on Today at once', async () => {
  const p = await phone(NOW);
  await openApp('/growth?section=lists');
  await press(await button('Make a list'));
  await press(await button(/^Medicines,/));
  await press(await last('Make the list'));
  // Straight on to the first thing in it, for every day, as a medicine mostly is
  await screen.findByText('Add to Medicines');
  await press(await button('Add it'));
  expect(await screen.findByText('Give it a name')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('What to call it'), '  White   tablet ');
  await press(screen.getByLabelText('2 times'));
  await press(await button('Add it, and another'));
  await fireEvent.changeText(await screen.findByLabelText('What to call it'), 'Drops');
  await press(await button('Add it'));
  await settle(300);
  expect(await lists(p)).toMatchObject([{ name: 'Medicines', place: 'health', items: [{ name: 'White tablet', kind: 'DONE', perDay: 2, when: { days: ALL } }, { name: 'Drops', when: { days: ALL } }] }]);
  await openApp('/today');
  await settle(200);
  await press(await screen.findByRole('checkbox', { name: 'White tablet: Not yet' }).catch(() => screen.findByLabelText(/^White tablet: /)));
  await settle(200);
  expect(await screen.findByText('Medicines · 1 of 2 today · Done at 2:00 PM')).toBeTruthy();
});

it('a measurement keeps its number, is changed, and is taken back with Undo', async () => {
  const p = await phone(NOW);
  const { log } = await medicines(p, { name: 'Weight', kind: 'AMOUNT', word: 'kg', when: undefined });
  await log('2026-12-10', { n: 73 });
  await openApp('/growth?section=lists');
  await press(await button(/^Weight, 73 kg/));
  await press(await last('Log it'));
  expect((await screen.findAllByText(/number/i)).length).toBeGreaterThan(0);
  await fireEvent.changeText(screen.getByLabelText('kg'), '72,4');
  await press(await last('Log it'));
  await settle(200);
  expect(toast()?.message).toBe('Weight logged');
  expect((await lists(p))[0]!.items[0]).toMatchObject({ uses: 2, last: { n: 72.4, date: '2026-12-14' } });
  await act(async () => toast()!.onAction!());
  await settle(200);
  expect((await lists(p))[0]!.items[0]).toMatchObject({ uses: 1, last: { n: 73 } });
});

it('is put away with its days kept, comes back, and is only deleted after being told what goes', async () => {
  const p = await phone(NOW);
  const { log } = await medicines(p);
  await log('2026-12-10');
  await log('2026-12-11');
  await openApp('/growth?section=lists');
  await press(await button('Change Medicines'));
  await press(await button('Put it away, and keep its days'));
  await settle(200);
  await press(await button('Medicines'));
  await settle(200);
  expect((await lists(p))[0]).toMatchObject({ archivedAt: null, items: [{ uses: 2 }] });
  await press(await button('Change Medicines'));
  await press(await button(/^Delete/));
  expect(await screen.findByText('Delete Medicines?')).toBeTruthy();
  expect(screen.getByText(/^2 logs would go with it/)).toBeTruthy();
  await press(await last(/^Delete/));
  await settle(200);
  expect(await lists(p)).toEqual([]);
});

it('is in Health, in Rhythm and in the Health report by itself, and says nothing of what wasn’t logged', async () => {
  const p = await phone(NOW);
  const { log } = await medicines(p);
  for (const d of ['2026-12-08', '2026-12-09', '2026-12-11']) await log(d);
  for (const path of ['/growth?section=health', '/rhythm', '/rhythm/health?period=month&from=2026-12-01&to=2026-12-14']) {
    await openApp(path);
    await settle(300);
    expect((await screen.findAllByText('Medicines')).length).toBeGreaterThan(0);
    expect(screen.queryByText(/missed/i)).toBeNull();
  }
  expect(screen.getByText('3 days')).toBeTruthy();
  await openApp('/rhythm/day/2026-12-09');
  await settle(200);
  expect(await screen.findByText('Medicines')).toBeTruthy();
  // A day it wasn't logged on has nothing about it
  await openApp('/rhythm/day/2026-12-10');
  await settle(200);
  expect(screen.queryByText('Medicines')).toBeNull();
});
