import '../__testutils__/mocks';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import type { RoutineItem } from '@/api/routine';
import { sequenceOf } from '@/features/routine/order';
import { openApp, press, settle, tearDown, useSmokeClock } from '../__testutils__/app';
import { phone } from '../__testutils__/phone';

/** Putting the routine in order, on the real screens with the counting that is on the phone behind them. */
jest.setTimeout(120_000);
beforeEach(useSmokeClock);
afterEach(async () => {
  await tearDown();
  jest.useRealTimers();
});
const NOW = new Date(2026, 11, 14, 14, 0);
const DAY = '2026-12-14';
const button = (name: string | RegExp) => screen.findByRole('button', { name });
const HABIT = 64;
const PRAYER = 28;

async function routine(parts: Record<string, string> = {}) {
  const p = await phone(NOW);
  const ids: Record<string, string> = {};
  for (const name of ['Walk', 'Read', 'Rest']) ids[name] = await p.habit({ name, unit: 'TIMES', target: 1, ...(parts[name] && { part: parts[name] }) }, DAY);
  const day = async () => {
    const all = await p.send<RoutineItem[]>('GET', '/routine/items');
    return sequenceOf(all).map((k) => all.find((i) => i.id === k)?.name ?? k).join(' ');
  };
  return { ids, day, p };
}
async function plan() {
  await openApp('/plan?section=routine');
  await settle(200);
  await act(async () => {
    for (const row of screen.getByTestId('drag-list').children as Parameters<typeof fireEvent>[0][])
      fireEvent(row, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 350, height: String(row.props.testID ?? '').startsWith('drag-row') ? HABIT : PRAYER } } });
  });
}
type Touch = (e: object, m: object) => void;
const manager = { activate: jest.fn(), fail: jest.fn(), end: jest.fn() };
const grip = (id: string) => (getByGestureTestId(`grip-${id}`) as unknown as { handlers: Record<'onTouchesDown' | 'onTouchesMove' | 'onTouchesUp' | 'onTouchesCancelled', Touch> }).handlers;
const touch = (y: number) => ({ pointerType: 0, numberOfTouches: 1, changedTouches: [{ id: 1, x: 10, y: 10, absoluteX: 350, absoluteY: y }] });
/** Down on its grip, along the way, and up. */
async function drag(id: string, by: number, end: 'onTouchesUp' | 'onTouchesCancelled' = 'onTouchesUp') {
  await act(async () => {
    grip(id).onTouchesDown(touch(300), manager);
    for (let n = 1; n <= 8; n += 1) grip(id).onTouchesMove(touch(300 + (by * n) / 8), manager);
    grip(id)[end](touch(300 + by), manager);
  });
  await settle(300);
}

it('a habit dragged between two other prayers stands there', async () => {
  const { ids, day } = await routine();
  await plan();
  expect(await day()).toBe('FAJR Walk ZUHR Read ASR Rest MAGHRIB ISHA');
  // Past Dhuhr, Read, Asr, Rest and Maghrib
  await drag(ids.Walk!, PRAYER * 3 + HABIT * 2);
  expect(await day()).toBe('FAJR ZUHR Read ASR Rest MAGHRIB Walk ISHA');
  expect(manager.activate).toHaveBeenCalled();
});

it('a touch that is taken away moves nothing', async () => {
  const { ids, day } = await routine();
  await plan();
  await drag(ids.Walk!, 200, 'onTouchesCancelled');
  expect(await day()).toBe('FAJR Walk ZUHR Read ASR Rest MAGHRIB ISHA');
});

it('a morning habit put in the evening becomes one, says so, and Undo takes both back', async () => {
  const { ids, day, p } = await routine({ Walk: 'MORNING' });
  await plan();
  const before = await day();
  await drag(ids.Walk!, 600);
  const part = async () => (await p.send<RoutineItem[]>('GET', '/routine/items')).find((i) => i.id === ids.Walk)!.part;
  expect(await day()).toMatch(/ISHA Walk$/);
  expect(await part()).toBe('EVENING');
  expect(screen.getByText('“Walk” is an evening thing now')).toBeTruthy();
  await press(await button('Undo'));
  await settle(200);
  expect([await day(), await part()]).toEqual([before, 'MORNING']);
});

it('a screen reader moves it one place at a time, from its row', async () => {
  const { day } = await routine();
  await plan();
  const row = await button(/^Walk/);
  expect(row.props.accessibilityActions.map((a: { label: string }) => a.label)).toEqual(['Move up', 'Move down']);
  await act(async () => fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'down' } }));
  await settle(200);
  expect(await day()).toBe('FAJR ZUHR Walk Read ASR Rest MAGHRIB ISHA');
});

it('put elsewhere on Today it stays there every day after one word, and Undo takes that back', async () => {
  const { day, p, ids } = await routine();
  await openApp('/today');
  await settle(200);
  await press(await button('More ways to use the bar'));
  await press(await button(/^Move something/));
  // The sheet's: its row in the routine has the same name
  await press((await screen.findAllByRole('button', { name: 'Walk' }))[0]!);
  await press(await button('After Maghrib'));
  await settle(200);
  expect(screen.getByText('Walk is after Maghrib today')).toBeTruthy();
  // For today only, until they say more
  expect((await p.send<RoutineItem[]>('GET', '/routine/items')).some((i) => i.spot)).toBe(false);
  await press(await button('Every day'));
  await settle(200);
  expect(screen.getByText('Walk is after Maghrib every day')).toBeTruthy();
  const spots = Object.fromEntries((await p.send<RoutineItem[]>('GET', '/routine/items')).map((i) => [i.id, i.spot]));
  expect(spots[ids.Walk!]).toBe('MAGHRIB');
  expect(await day()).toMatch(/MAGHRIB Walk ISHA$/);
  await press(await button('Undo'));
  await settle(200);
  expect(await day()).toMatch(/^FAJR Walk/);
});
