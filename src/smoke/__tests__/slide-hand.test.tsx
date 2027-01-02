import '../__testutils__/mocks';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { openApp, press, settle, tearDown, useSmokeClock } from '../__testutils__/app';
import { phone } from '../__testutils__/phone';

/**
 * What a hand does on the day's bar on Today (pull up to fill, take
 * one out and move it), on the real screens with the counting
 * that is on the phone behind them: what is logged, and that one Undo takes
 * all of it back.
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
const WIDTH = 340;

async function today() {
  const p = await phone(NOW);
  const ids = { Walk: await p.habit({ name: 'Walk', unit: 'TIMES', target: 1 }, DAY), Read: await p.habit({ name: 'Read', unit: 'PAGES', target: 5 }, DAY), Rest: await p.habit({ name: 'Rest', unit: 'TIMES', target: 1 }, DAY) };
  await openApp('/today');
  await settle(200);
  const box = screen.getByTestId('day-slide').children.at(-1) as Parameters<typeof fireEvent>[0];
  await act(async () => fireEvent(box, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: WIDTH, height: 132 } } }));
  const logged = async () => {
    const { routine } = await p.send<{ routine: { itemId: string; amount: number }[] }>('GET', '/tracking/summary', undefined, { date: DAY });
    return Object.fromEntries(Object.entries(ids).flatMap(([name, id]) => routine.filter((r) => r.itemId === id && r.amount > 0).map((r) => [name, r.amount])));
  };
  const prayers = async () => (await p.send<{ items: { prayerName: string; prayerStatus?: { name: string } }[] }>('GET', '/tracking/prayers/daily', undefined, { date: DAY })).items.map((i) => `${i.prayerName} ${({ PRAYED_ON_TIME: 'prayed', PRAYED_LATE: 'later', MISSED: 'missed' } as Record<string, string>)[i.prayerStatus?.name ?? ''] ?? i.prayerStatus?.name}`).sort();
  return { logged, prayers };
}
const manager = { activate: jest.fn(), fail: jest.fn(), end: jest.fn() };
type Touch = (e: object, m: object) => void;
const hand = () => (getByGestureTestId('day-slide-hand') as unknown as { handlers: Record<'onTouchesDown' | 'onTouchesMove' | 'onTouchesUp', Touch> }).handlers;
const at = (x: number, y: number) => ({ pointerType: 0, changedTouches: [{ id: 1, x, y }] });
const down = (x: number, y = 54) => act(async () => hand().onTouchesDown(at(x, y), manager));
const move = (x: number, y = 54) => act(async () => hand().onTouchesMove(at(x, y), manager));
const up = (x: number, y = 54) => act(async () => hand().onTouchesUp(at(x, y), manager));
const names = () => String(screen.getByTestId('day-slide-bar').props.accessibilityValue.text).split(',')[0]!;
/** Slides over the whole bar and says where each piece is. */
async function places() {
  const found: Record<string, number[]> = {};
  await down(2);
  await move(14);
  for (let x = 14; x < WIDTH; x += 3) {
    await move(x);
    (found[names()] ??= []).push(x);
  }
  await up(WIDTH - 2);
  await settle(100);
  return Object.fromEntries(Object.entries(found).map(([n, xs]) => [n, xs[Math.floor(xs.length / 2)]!]));
}
/** Holds where it comes down until it is held, then goes along the way, a step for every frame. */
const hold = (...way: [number, number][]) =>
  act(async () => {
    const rest = (ms: number) => new Promise((r) => setTimeout(r, ms));
    hand().onTouchesDown(at(...way[0]!), manager);
    await rest(600);
    for (const point of way.slice(1)) {
      hand().onTouchesMove(at(...point), manager);
      await rest(16);
    }
    await rest(200);
  });
const line = ([ax, ay]: [number, number], [bx, by]: [number, number], n = 16) => Array.from({ length: n }, (_, k): [number, number] => [ax + ((bx - ax) * (k + 1)) / n, ay + ((by - ay) * (k + 1)) / n]);

it('held and pulled up, a piece fills to the amount that is shown, and Undo takes it back', async () => {
  const p = await today();
  const x = (await places()).Read!;
  await hold([x, 54], ...line([x, 54], [x, -60]));
  const shown = screen.getAllByText(/^\d of 5 pages$/)[0]!.props.children as string;
  expect(await p.logged()).toEqual({});
  await up(x, -60);
  await settle(300);
  const n = Number(shown[0]);
  expect(n).toBeGreaterThan(0);
  expect(await p.logged()).toEqual({ Read: n });
  await press(await screen.findByRole('button', { name: 'Undo' }));
  await settle(300);
  expect(await p.logged()).toEqual({});
});

const choose = async (name: RegExp | string) => {
  await press(await screen.findByRole('button', { name }));
  await settle(500);
};

it('held and taken along the whole day, nothing is logged, asked or offered to be taken back', async () => {
  const p = await today();
  await hold([20, 54], ...line([20, 54], [WIDTH - 4, 54], 40));
  await up(WIDTH - 4);
  await settle(400);
  expect(await p.logged()).toEqual({});
  expect(await p.prayers()).toEqual([]);
  expect(screen.queryByText(/^How did you pray/)).toBeNull();
  expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  await press(screen.getByRole('button', { name: 'More ways to use the bar' }));
  expect(screen.queryByText(/several/i)).toBeNull();
});

it('held and taken down, a thing is put after another prayer for today, logs nothing, and Undo puts it back', async () => {
  const p = await today();
  const before = await places();
  const x = before.Walk!;
  await hold([x, 54], ...line([x, 54], [x, 130]), ...line([x, 130], [WIDTH - 4, 130], 40));
  expect(screen.getByText('After Isha, today only')).toBeTruthy();
  await up(WIDTH - 4, 130);
  await settle(900);
  const after = await places();
  expect(after.Walk!).toBeGreaterThan(after.Isha!);
  expect(await p.logged()).toEqual({});
  await press(screen.getByRole('button', { name: 'Undo' }));
  await settle(300);
  expect((await places()).Walk!).toBeLessThan(after.Isha!);
});

it('pulled up, what is only done or not is said to be done with an Undo beside it; from its name it is two presses', async () => {
  const p = await today();
  const x = (await places()).Walk!;
  await hold([x, 54], ...line([x, 54], [x, -60]));
  await up(x, -60);
  await settle(300);
  expect(await p.logged()).toEqual({ Walk: 1 });
  expect(screen.getByText('Walk is done')).toBeTruthy();
  await choose('Undo');
  expect(await p.logged()).toEqual({});
  await choose('Options for Walk');
  await choose('Mark it done');
  expect(await p.logged()).toEqual({ Walk: 1 });
});
