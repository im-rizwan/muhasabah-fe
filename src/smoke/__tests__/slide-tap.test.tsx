import '../__testutils__/mocks';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { OwnList } from '@/api/own';
import { openApp, press, settle, tearDown, useSmokeClock } from '../__testutils__/app';
import { phone } from '../__testutils__/phone';

/**
 * A tap on a piece of the day on Today opens what its row in the list under it
 * opens, on the real screens with the counting that is on the phone behind them.
 */
jest.setTimeout(120_000);
beforeEach(useSmokeClock);
afterEach(async () => {
  await tearDown();
  jest.useRealTimers();
});
// Dhuhr's time, with Asr and what follows still to come
const NOW = new Date(2026, 11, 14, 14, 0);
const DAY = '2026-12-14';
const ALL = [0, 1, 2, 3, 4, 5, 6];

async function today() {
  const p = await phone(NOW);
  await p.habit({ name: 'Walk', unit: 'TIMES', target: 1 }, DAY);
  await p.habit({ name: 'Read', unit: 'PAGES', target: 5 }, DAY);
  const { id: list } = await p.send<OwnList>('POST', '/own/lists', { name: 'Medicines', icon: 'health', place: 'health' });
  for (const [name, kind] of [['Tablet', 'DONE'], ['Weight', 'AMOUNT']]) await p.send('POST', `/own/lists/${list}/items`, { name, kind, when: { days: ALL } });
  const refs = (of: string) => p.send<{ id: string }[]>('GET', `/reference/${of}`);
  await p.send('POST', '/tracking/tasks', { title: 'Call home', date: DAY, taskStatusId: (await refs('task-statuses'))[0]!.id, taskPriorityId: (await refs('task-priorities'))[0]!.id });
  await openApp('/today');
  await settle(200);
  const box = screen.getByTestId('day-slide').children.at(-1) as Parameters<typeof fireEvent>[0];
  await act(async () => fireEvent(box, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 340, height: 132 } } }));
  return p;
}
const bar = () => screen.getByTestId('day-slide-bar');
const act_ = async (actionName: string) => {
  await act(async () => fireEvent(bar(), 'accessibilityAction', { nativeEvent: { actionName } }));
  await settle();
};
const at = () => String(bar().props.accessibilityValue.text).split(',')[0]!;
async function goTo(name: string) {
  const go = (actionName: string) => act(async () => fireEvent(bar(), 'accessibilityAction', { nativeEvent: { actionName } }));
  for (let was = ''; was !== at(); ) {
    was = at();
    await go('decrement');
  }
  for (let was = ''; was !== at() && at() !== name; ) {
    was = at();
    await go('increment');
  }
  expect(at()).toBe(name);
}
/** What is on the page to press, choose or read as a heading. */
const seen = () => ['header', 'button', 'radio', 'spinbutton'].flatMap((role) => screen.queryAllByRole(role as 'button').map((e) => `${role}: ${e.props.accessibilityLabel ?? e.props.children}`));
const opens = async (go: () => Promise<void>) => {
  const before = seen();
  await go();
  await settle(100);
  const now = seen().filter((s) => !before.includes(s));
  await press((await screen.findAllByRole('button', { name: 'Close' })).at(-1)!);
  await settle(400);
  return now;
};

it('opens the same as the row does, for every kind of thing', async () => {
  await today();
  const row = { Fajr: /^Fajr, /, Dhuhr: /^Dhuhr, /, Walk: /^Walk/, Read: /^Read, /, Tablet: /^Tablet, /, Weight: /^Weight, /, 'Call home': /^Call home/ };
  for (const [name, words] of Object.entries(row)) {
    await goTo(name);
    const pill = await opens(() => act_('activate'));
    // The task is under the other tab; the prayers and the Quran stand by themselves
    await press(await screen.findByRole('radio', { name: name === 'Call home' ? /^Tasks/ : /^Routine/ }));
    const list = await opens(async () => press(screen.getAllByRole('button', { name: words }).at(-1)!));
    expect([name, pill]).toEqual([name, list]);
    expect(pill.length).toBeGreaterThan(1);
  }
});

it('a prayer still to come opens nothing, as in the list', async () => {
  await today();
  await goTo('Isha');
  expect(bar().props.accessibilityActions).toHaveLength(2);
  await act_('activate');
  expect(screen.queryByRole('radio', { name: /^Prayed later/ })).toBeNull();
});

it('logs a prayer the way it was from the piece, and shows that choice when it is opened again', async () => {
  const p = await today();
  await goTo('Fajr');
  await act_('activate');
  await press(await screen.findByRole('radio', { name: /^Prayed later/ }));
  await press(screen.getByRole('button', { name: 'Done' }));
  await waitFor(async () => expect((await p.send<{ items: { prayerName: string; status: { name: string } }[] }>('GET', '/tracking/prayers/daily', undefined, { date: DAY })).items).toHaveLength(1));
  await settle(400);
  await goTo('Fajr');
  expect(bar().props.accessibilityValue.text).toMatch(/^Fajr, Prayed later/);
  await act_('activate');
  expect(await screen.findByRole('radio', { name: /^Prayed later/ })).toBeChecked();
  expect(screen.getByRole('button', { name: 'Clear this log' })).toBeTruthy();
});
