import '../__testutils__/mocks';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { openApp, press, settle, tearDown, useSmokeClock } from '../__testutils__/app';
import { phone } from '../__testutils__/phone';

/**
 * The day's bar goes to the day before, and steps back to the week and the
 * weeks: with a hand, and by its button, on the real screens with the counting
 * that is on the phone behind them.
 */
jest.setTimeout(120_000);
beforeEach(useSmokeClock);
afterEach(async () => {
  await tearDown();
  jest.useRealTimers();
});
const NOW = new Date(2026, 11, 14, 14, 0);
const [DAY, YESTERDAY, LAST_WEEK] = ['2026-12-14', '2026-12-13', '2026-12-08'];
const WIDTH = 340;

async function today(at = NOW) {
  const p = await phone(at, { createdAt: '2026-11-20T08:00:00.000Z' });
  const walk = await p.habit({ name: 'Walk', unit: 'TIMES', target: 1 }, '2026-12-01');
  await p.tick(walk, LAST_WEEK);
  await openApp('/today');
  await settle(400);
  const box = screen.getByTestId('day-slide').children.at(-1) as Parameters<typeof fireEvent>[0];
  await act(async () => fireEvent(box, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: WIDTH, height: 132 } } }));
  await settle(300);
  const on = async (date: string) => {
    const day = await p.send<{ dailyPrayers: unknown[]; routine: { amount: number }[] }>('GET', '/tracking/summary', undefined, { date });
    return { prayers: day.dailyPrayers.length, walk: day.routine.filter((r) => r.amount > 0).length };
  };
  return { on };
}
const manager = { activate: jest.fn(), fail: jest.fn(), end: jest.fn() };
type Touch = (e: object, m: object) => void;
type Points = [number, number, number][];
const hand = () => (getByGestureTestId('day-slide-hand') as unknown as { handlers: Record<'onTouchesDown' | 'onTouchesMove' | 'onTouchesUp', Touch> }).handlers;
const touch = (...points: Points) => ({ pointerType: 0, changedTouches: points.map(([id, x, y]) => ({ id, x, y })) });
const rest = (ms: number) => new Promise((r) => setTimeout(r, ms));
const bar = () => screen.getByTestId('day-slide-bar').props;
const said = () => String(bar().accessibilityValue.text);
const names = () => said().split(',')[0]!;
const act_ = async (actionName: string) => {
  await act(async () => fireEvent(screen.getByTestId('day-slide-bar'), 'accessibilityAction', { nativeEvent: { actionName } }));
  await settle();
};
/** Slides from the middle past the first piece, and stays there a moment. */
const past = () =>
  act(async () => {
    hand().onTouchesDown(touch([1, 120, 54]), manager);
    for (let x = 110; x >= -16; x -= 9) {
      hand().onTouchesMove(touch([1, x, 54]), manager);
      await rest(12);
    }
    await rest(400);
    hand().onTouchesUp(touch([1, -16, 54]), manager);
    await rest(700);
  });
/** Two fingers, from `a` apart to `b`. */
const pinch = (a: number, b: number, x = 170) =>
  act(async () => {
    hand().onTouchesDown(touch([1, x - a / 2, 54]), manager);
    hand().onTouchesDown(touch([2, x + a / 2, 54]), manager);
    for (let k = 1; k <= 12; k += 1) {
      const d = a + ((b - a) * k) / 12;
      hand().onTouchesMove(touch([1, x - d / 2, 54], [2, x + d / 2, 54]), manager);
      await rest(14);
    }
    hand().onTouchesUp(touch([1, x - b / 2, 54]), manager);
    hand().onTouchesUp(touch([2, x + b / 2, 54]), manager);
    await rest(700);
  });
const ways = async (row: string | RegExp) => {
  await press(screen.getByRole('button', { name: 'More ways to use the bar' }));
  await press(await screen.findByRole('button', { name: row }));
  await settle(400);
};

it('slides on into yesterday: what is done there is logged there, and Today leads back', async () => {
  const p = await today();
  await past();
  expect(screen.getByText('Yesterday')).toBeTruthy();
  // Nothing says what wasn't done
  expect(screen.queryByText(/ left$/)).toBeNull();
  while (names() !== 'Asr') {
    const was = names();
    await act_('increment');
    if (was === names()) throw new Error('no Asr yesterday');
  }
  await press(screen.getByTestId('day-slide-do'));
  await settle(400);
  expect([await p.on(YESTERDAY), await p.on(DAY)]).toEqual([{ prayers: 1, walk: 0 }, { prayers: 0, walk: 0 }]);
  await press(screen.getByRole('button', { name: 'Back to today' }));
  await settle(400);
  expect(screen.queryByText('Yesterday')).toBeNull();
  expect(names()).toBe('Dhuhr');
});

it('a pinch steps back to the week and on to the weeks; a tap on a day goes into it', async () => {
  await today();
  await pinch(200, 118);
  expect(bar().accessibilityLabel).toBe('The week');
  expect(said()).toBe('Today, Monday 14 December, Today');
  await pinch(200, 118);
  expect(bar().accessibilityLabel).toBe('The last five weeks');
  // Six days back, a row over this one: a light day, for the walk
  for (let k = 0; k < 6; k += 1) await act_('decrement');
  expect(said()).toBe('Tuesday 8 December, A light day');
  await act_('activate');
  await settle(500);
  expect(bar().accessibilityLabel).toBe('Your day');
  expect(screen.getByText('Tuesday 8 December')).toBeTruthy();
  while (names() !== 'Walk') await act_('increment');
  expect(said()).toMatch(/^Walk, Done/);
});

it('every way is a button too: yesterday, the week, several at once and moving', async () => {
  const p = await today();
  await ways('Yesterday');
  expect(screen.getByText('Yesterday')).toBeTruthy();
  await press(screen.getByRole('button', { name: 'Back to today' }));
  await settle(400);
  await ways('The week');
  expect(bar().accessibilityLabel).toBe('The week');
  await press(screen.getByRole('button', { name: 'Back to today' }));
  await settle(500);
  await ways(/^Move something/);
  await press((await screen.findAllByRole('button', { name: 'Walk' })).at(-1)!);
  await press(await screen.findByRole('button', { name: 'After Isha' }));
  await settle(400);
  const order: string[] = [];
  for (let was = ''; was !== names(); ) {
    was = names();
    await act_('increment');
    order.push(names());
  }
  expect(order.at(-1)).toBe('Walk');
  expect(await p.on(DAY)).toEqual({ prayers: 0, walk: 0 });
});

it('the bar never goes to a day before they were here', async () => {
  await phone(NOW, { createdAt: '2026-12-14T03:00:00.000Z' });
  await openApp('/today');
  await settle(400);
  await press(screen.getByRole('button', { name: 'More ways to use the bar' }));
  expect(screen.queryByRole('button', { name: 'Yesterday' })).toBeNull();
});
