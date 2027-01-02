import '../__testutils__/mocks';
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { AccessibilityInfo, AppState, type AppStateStatus } from 'react-native';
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
/** Slides from the middle to a place, and stops there with the finger down. */
const slideTo = (to: number) =>
  act(async () => {
    hand().onTouchesDown(touch([1, 170, 54]), manager);
    for (let k = 1; k <= 12; k += 1) {
      hand().onTouchesMove(touch([1, 170 + ((to - 170) * k) / 12, 54]), manager);
      await rest(12);
    }
    await rest(120);
  });
const lift = (x: number) =>
  act(async () => {
    hand().onTouchesUp(touch([1, x, 54]), manager);
    await rest(700);
  });
/** Two fingers, from `a` apart to `b`. */
const pinch = (a: number, b: number, x = 170, y = 54) =>
  act(async () => {
    hand().onTouchesDown(touch([1, x - a / 2, y]), manager);
    hand().onTouchesDown(touch([2, x + a / 2, y]), manager);
    for (let k = 1; k <= 12; k += 1) {
      const d = a + ((b - a) * k) / 12;
      hand().onTouchesMove(touch([1, x - d / 2, y], [2, x + d / 2, y]), manager);
      await rest(14);
    }
    hand().onTouchesUp(touch([1, x - b / 2, y]), manager);
    hand().onTouchesUp(touch([2, x + b / 2, y]), manager);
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
  expect(screen.getAllByText('Yesterday').length).toBeGreaterThan(0);
  // Nothing says what wasn't done
  expect(screen.queryByText(/ left$/)).toBeNull();
  while (names() !== 'Asr') {
    const was = names();
    await act_('increment');
    if (was === names()) throw new Error('no Asr yesterday');
  }
  await act_('do');
  await settle(400);
  expect([await p.on(YESTERDAY), await p.on(DAY)]).toEqual([{ prayers: 1, walk: 0 }, { prayers: 0, walk: 0 }]);
  await press(screen.getByTestId('day-slide-today'));
  await settle(400);
  expect(screen.queryByText('Yesterday')).toBeNull();
  expect(names()).toBe('Dhuhr');
});

it('a quick slide goes by where the finger lifts, also when no move was told from there', async () => {
  await today();
  await act(async () => {
    hand().onTouchesDown(touch([1, 170, 54]), manager);
    hand().onTouchesMove(touch([1, 120, 54]), manager);
    hand().onTouchesMove(touch([1, 45, 54]), manager);
    hand().onTouchesUp(touch([1, -6, 54]), manager);
    await rest(300);
  });
  await settle(300);
  expect(screen.getByTestId('day-page')).toBeTruthy();
});

it('at the end the other day is named and comes in; turned back it stays, let go it goes there, and on to the one before', async () => {
  await today();
  await slideTo(4);
  expect(screen.getAllByText('Yesterday').length).toBeGreaterThan(0);
  expect(screen.getByText('Let go to go there')).toBeTruthy();
  // The page is on today for as long as the finger is down
  expect(screen.queryByRole('button', { name: 'Back to today' })).toBeNull();
  await act(async () => {
    hand().onTouchesMove(touch([1, 60, 54]), manager);
    await rest(200);
  });
  expect(screen.queryByText('Yesterday')).toBeNull();
  await lift(60);
  expect(screen.queryByText('Yesterday')).toBeNull();
  await slideTo(4);
  await lift(4);
  expect(screen.getAllByText('Yesterday').length).toBeGreaterThan(0);
  await slideTo(4);
  expect(screen.getAllByText('Saturday 12 December').length).toBeGreaterThan(0);
  await lift(4);
  expect(screen.getAllByText('Saturday 12 December').length).toBeGreaterThan(0);
  // And back at the other end
  await slideTo(WIDTH - 4);
  expect(screen.getByText('Let go to go there')).toBeTruthy();
  await lift(WIDTH - 4);
  await slideTo(WIDTH - 4);
  await lift(WIDTH - 4);
  expect(screen.queryByText('Yesterday')).toBeNull();
  // Today's right end leads nowhere
  expect(screen.queryByTestId('day-slide-after')).toBeNull();
  await slideTo(WIDTH - 2);
  expect(screen.queryByText('Let go to go there')).toBeNull();
  await lift(WIDTH - 2);
});

it('a pinch steps back to the week and on to the weeks; a tap on a day goes into it', async () => {
  await today();
  await pinch(200, 118);
  expect(bar().accessibilityLabel).toBe('Seven days');
  expect(said()).toBe('Monday 14 December, Nothing logged yet');
  await pinch(200, 118);
  expect(bar().accessibilityLabel).toBe('The last five weeks');
  // Six days back, a row over this one: a light day, for the walk
  for (let k = 0; k < 6; k += 1) await act_('decrement');
  expect(said()).toBe('Tuesday 8 December, A light day');
  await act_('activate');
  await settle(500);
  expect(bar().accessibilityLabel).toBe('Your day');
  expect(screen.getByRole('header', { name: 'Tuesday 8 December' })).toBeTruthy();
  while (names() !== 'Walk') await act_('increment');
  expect(said()).toMatch(/^Walk, Done/);
});

it('every way is a button too: yesterday, the week, several at once and moving', async () => {
  const p = await today();
  await ways('Yesterday');
  expect(screen.getAllByText('Yesterday').length).toBeGreaterThan(0);
  await ways('The day before');
  expect(screen.getAllByText('Saturday 12 December').length).toBeGreaterThan(0);
  await ways('The day after');
  expect(screen.getAllByText('Yesterday').length).toBeGreaterThan(0);
  await press(screen.getByTestId('day-slide-today'));
  await settle(400);
  await ways('Seven days');
  expect(bar().accessibilityLabel).toBe('Seven days');
  await press(screen.getByTestId('day-slide-today'));
  await settle(500);
  await ways(/^Move something/);
  await press((await screen.findAllByRole('button', { name: 'Walk' }))[0]!);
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

it('after stepping back and in again a slide past the end still goes to yesterday', async () => {
  await today();
  await pinch(320, 96);
  expect(bar().accessibilityLabel).toBe('The last five weeks');
  await pinch(80, 330, 316, 166);
  expect(bar().accessibilityLabel).toBe('Your day');
  await past();
  expect(screen.getAllByText('Yesterday').length).toBeGreaterThan(0);
});

it('the page follows the bar: another day is named, shows only its own things, and takes what is ticked there', async () => {
  const p = await today();
  expect(screen.getByText('Salah today')).toBeTruthy();
  await ways('Yesterday');
  const page = within(screen.getByTestId('day-page'));
  expect(page.getByRole('header', { name: 'Yesterday' })).toBeTruthy();
  expect(page.getByText(/^Sunday 13 December · /)).toBeTruthy();
  expect(page.getByText('Salah yesterday')).toBeTruthy();
  // A day gone by takes no plans
  expect(screen.queryByTestId('today-add-task')).toBeNull();
  // Nothing of today stands under yesterday's name, and what is only ever about now steps back
  for (const id of ['quran-today', 'screen-time-today', 'other-ibadah']) expect(screen.queryByTestId(id)).toBeNull();
  for (const words of ['Salah today', 'Logged today', 'Add a task', 'Add to your routine']) expect(screen.queryByText(words)).toBeNull();
  expect(screen.queryByRole('radio', { name: /^Goals/ })).toBeNull();
  await press(page.getByRole('checkbox', { name: /^Walk: / }));
  await press(page.getByRole('checkbox', { name: /^Fajr: / }));
  await settle(400);
  expect([await p.on(YESTERDAY), await p.on(DAY)]).toEqual([{ prayers: 1, walk: 1 }, { prayers: 0, walk: 0 }]);
  // The day before is a page of its own
  await press(page.getByRole('radio', { name: /^Tasks/ }));
  expect(page.getByText('No tasks that day')).toBeTruthy();
  await press(page.getByRole('button', { name: 'Back to today' }));
  await settle(400);
  expect(screen.queryByTestId('day-page')).toBeNull();
  expect(screen.getByText('Salah today')).toBeTruthy();
  await press(screen.getByRole('radio', { name: /^Routine/ }));
  expect(screen.getByRole('checkbox', { name: /^Walk: Not yet/ })).toBeTruthy();
});

it('opened again after a while, the app shows today; after a glance elsewhere it still shows the day they were on', async () => {
  const listeners = new Set<(state: AppStateStatus) => void>();
  // Put back by hand: a spy would leave nothing of React Native's own stand-in
  const own = AppState.addEventListener;
  AppState.addEventListener = ((type: string, listener: (state: AppStateStatus) => void) => {
    if (type === 'change') listeners.add(listener);
    return { remove: () => listeners.delete(listener) };
  }) as never;
  const appState = (state: AppStateStatus) => [...listeners].forEach((l) => l(state));
  await today();
  await ways('Yesterday');
  const leaveFor = async (ms: number) => {
    await act(async () => appState('background'));
    jest.setSystemTime(Date.now() + ms);
    await act(async () => appState('active'));
    await settle(400);
  };
  await leaveFor(20_000);
  expect(screen.getByTestId('day-page')).toBeTruthy();
  await leaveFor(5 * 60_000);
  expect(screen.queryByTestId('day-page')).toBeNull();
  expect(screen.getByText('Salah today')).toBeTruthy();
  AppState.addEventListener = own;
});

// The last one: its spy takes React Native's own stand-in away with it
it('with reduced motion a pinch steps back too, at once', async () => {
  const still = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  await today();
  await pinch(260, 150);
  expect(bar().accessibilityLabel).toBe('Seven days');
  still.mockRestore();
});
