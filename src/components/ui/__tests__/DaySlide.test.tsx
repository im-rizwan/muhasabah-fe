import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { ThemeProvider } from '@/theme';
import { PAGE_MOVES, pageRan } from '@/utils/page-moves';
import { DaySlide } from '../DaySlide';
import type { PieceState, SlidePiece } from '../day-slide';

const WIDTH = 320;
const piece = (id: string, state: PieceState, prayer = false): SlidePiece => ({
  id, name: id, prayer, state, amount: 0,
  words: { done: 'Done', open: 'When you’re ready', due: 'Now · Not logged yet', later: 'Begins at 6:04 PM', missed: 'Can still be made up' }[state],
  action: state === 'later' ? null : state === 'done' ? `Take back ${id}` : `Do ${id}`,
  options: state === 'later' ? null : `Options for ${id}`,
  stops: state === 'later' ? [] : [{ part: 0, words: 'Not done' }, { part: 1, words: 'Done' }], at: state === 'done' ? 1 : 0, paints: !prayer && state === 'open', moves: false,
});
const DAY = [piece('Fajr', 'done', true), piece('Quran', 'open'), piece('Dhuhr', 'due', true), piece('Walk', 'open'), piece('Maghrib', 'later', true)];

const pressed = jest.fn();
const opened = jest.fn();
const filled = jest.fn();
const several = jest.fn();
const moved = jest.fn();
/** The day as Today holds it: a press does it, or takes it back. */
function Day({ of = DAY }: { of?: SlidePiece[] }) {
  const [pieces, setPieces] = useState(of);
  const left = pieces.filter((p) => p.state !== 'done').length;
  const turn = (ids: string[]) => setPieces((all) => all.map((x) => (ids.includes(x.id) ? piece(x.id, x.state === 'done' ? 'open' : 'done', x.prayer) : x)));
  const onPress = (p: SlidePiece) => {
    pressed(p.id);
    turn([p.id]);
  };
  const onSeveral = (all: SlidePiece[]) => {
    several(all.map((p) => p.id));
    turn(all.map((p) => p.id));
  };
  return <DaySlide pieces={pieces} onPress={onPress} onOpen={(p) => opened(p.id)} onFill={(p, n) => filled(p.id, n)} onSeveral={onSeveral} onMove={(p, after) => moved(p.id, after)} next="Maghrib at 6:04 PM" count={left ? { number: left, words: 'left' } : { number: null, words: 'All done' }} whole={{ title: 'Everything for today is done', words: 'May Allah accept it' }} />;
}

async function open(of?: SlidePiece[]) {
  await render(<ThemeProvider><Day of={of} /></ThemeProvider>);
  const bar = screen.getByTestId('day-slide').children.at(-1) as Parameters<typeof fireEvent>[0];
  await act(async () => fireEvent(bar, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: WIDTH, height: 132 } } }));
}
const bar = () => screen.getByTestId('day-slide-bar');
const said = () => bar().props.accessibilityValue.text;
const act_ = (actionName: string) => act(async () => fireEvent(bar(), 'accessibilityAction', { nativeEvent: { actionName } }));
const wait = (ms: number) => act(async () => new Promise((r) => setTimeout(r, ms)));
type Touch = (e: object, m: object) => void;
const manager = { activate: jest.fn(), fail: jest.fn(), end: jest.fn() };
/** One finger on the bar, as the phone tells of it: down, along the way (`ms` of rest where a number stands), and up. */
const finger = (...way: ([number, number] | number)[]) =>
  act(async () => {
    const { onTouchesDown, onTouchesMove, onTouchesUp } = (getByGestureTestId('day-slide-hand') as unknown as { handlers: Record<string, Touch> }).handlers;
    let [x, y] = way[0] as [number, number];
    const at = () => ({ pointerType: 0, changedTouches: [{ id: 1, x, y }] });
    onTouchesDown!(at(), manager);
    for (const step of way.slice(1)) {
      if (typeof step === 'number') await new Promise((r) => setTimeout(r, step));
      else {
        [x, y] = step;
        onTouchesMove!(at(), manager);
      }
    }
    onTouchesUp!(at(), manager);
  });
const tap = (x: number, y = 54) => finger([x, y]);

beforeEach(() => [pressed, opened, filled, several, moved, ...Object.values(manager)].forEach((f) => f.mockClear()));

it('opens on the prayer whose time it is, named, with where it stands', async () => {
  await open();
  expect(screen.getByText('Now · Not logged yet')).toBeTruthy();
  expect(screen.getByText('Maghrib at 6:04 PM')).toBeTruthy();
  expect(screen.getByLabelText('4 left')).toBeTruthy();
  expect(said()).toBe('Dhuhr, Now · Not logged yet. 4 left');
});

it('done, it is shown a moment, then the next thing takes its place; there is no button for it, and its name opens it', async () => {
  await open();
  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Options for Dhuhr' })));
  expect(opened).toHaveBeenCalledWith('Dhuhr');
  expect(pressed).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: 'Do Dhuhr' })).toBeNull();
  await act_('do');
  expect(pressed).toHaveBeenCalledWith('Dhuhr');
  expect(bar().props.accessibilityActions).toContainEqual({ name: 'do', label: 'Take back Dhuhr' });
  // A second one right after it is the same one
  await act_('do');
  expect(pressed).toHaveBeenCalledTimes(1);
  await wait(900);
  expect(said()).toBe('Walk, When you’re ready. 3 left');
});

it('one screen-reader slider: a swipe moves along the day, a double tap opens it, doing it is among its actions, and what can’t be done offers nothing', async () => {
  await open();
  await act_('increment');
  expect(said()).toBe('Walk, When you’re ready. 4 left');
  expect(bar().props.accessibilityActions).toEqual(expect.arrayContaining([{ name: 'activate', label: 'Options for Walk' }, { name: 'do', label: 'Do Walk' }]));
  await act_('increment');
  await act_('increment');
  expect(said()).toBe('Maghrib, Begins at 6:04 PM. 4 left');
  expect(bar().props.accessibilityActions).toHaveLength(2);
  await act_('activate');
  await act_('do');
  expect(pressed).not.toHaveBeenCalled();
  expect(opened).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: /Maghrib/ })).toBeNull();
  await act_('decrement');
  await act_('activate');
  expect(opened).toHaveBeenCalledWith('Walk');
  expect(pressed).not.toHaveBeenCalled();
  await act_('do');
  expect(pressed).toHaveBeenCalledWith('Walk');
});

it('sliding names each thing it passes; letting go does nothing', async () => {
  await open();
  await finger([160, 54], [100, 54], [4, 56]);
  expect(manager.activate).toHaveBeenCalledTimes(1);
  expect(said()).toBe('Fajr, Done. 4 left');
  expect(pressed).not.toHaveBeenCalled();
  expect(opened).not.toHaveBeenCalled();
});

it('pulling a piece up does it, once; pulling a done one down takes it back', async () => {
  await open();
  await finger([60, 54], [85, 54], [85, 30], [85, 0], [85, -30]);
  expect(pressed.mock.calls).toEqual([['Quran']]);
  await wait(350);
  await finger([60, 54], [85, 54], [85, 90], [85, 140]);
  expect(pressed.mock.calls).toEqual([['Quran'], ['Quran']]);
});

it('a tap on a piece chooses it and opens what there is to choose, done or not; it logs nothing by itself', async () => {
  await open();
  await tap(6);
  expect(said()).toBe('Fajr, Done. 4 left');
  expect(opened.mock.calls).toEqual([['Fajr']]);
  // The one that is chosen already opens too
  await tap(6);
  expect(opened.mock.calls).toEqual([['Fajr'], ['Fajr']]);
  expect(pressed).not.toHaveBeenCalled();
});

it('a tap on a prayer that is still to come only names it, as in the list', async () => {
  await open();
  await tap(WIDTH - 4);
  expect(said()).toBe('Maghrib, Begins at 6:04 PM. 4 left');
  expect(opened).not.toHaveBeenCalled();
});

it('a finger that goes on to scroll is left to the page, and opens nothing', async () => {
  await open();
  await finger([6, 54], [7, 40], [9, -60]);
  expect(manager.fail).toHaveBeenCalled();
  expect(manager.activate).not.toHaveBeenCalled();
  expect(opened).not.toHaveBeenCalled();
  expect(said()).toBe('Dhuhr, Now · Not logged yet. 4 left');
});

const water = (at: number): SlidePiece => ({ ...piece('Water', 'open'), words: `${at} of 5 glasses`, amount: at / 5, stops: [0, 1, 2, 3, 4, 5].map((n) => ({ part: n / 5, words: `${n} of 5 glasses` })), at });

it('held and pulled up an amount fills in steps, and what it says as the finger lifts is what is done', async () => {
  await open([piece('Fajr', 'done', true), water(1), piece('Dhuhr', 'due', true)]);
  await finger([160, 54], 420, [160, 20], [160, -4], 90);
  expect(filled.mock.calls).toEqual([['Water', 3]]);
  expect(pressed).not.toHaveBeenCalled();
  expect(opened).not.toHaveBeenCalled();
  // Back down before it lifts, nothing has happened
  await finger([160, 54], 420, [160, 0], [160, 30], [160, 54], 90);
  expect(filled).toHaveBeenCalledTimes(1);
});

it('held and swept along, the things it goes over are done together, and a prayer is not', async () => {
  await open([piece('Fajr', 'done', true), piece('Quran', 'open'), piece('Dhuhr', 'due', true), piece('Walk', 'open'), piece('Read', 'open'), piece('Maghrib', 'later', true)]);
  await finger([75, 54], 420, [120, 54], [200, 56], [226, 54], 90);
  expect(several.mock.calls).toEqual([[['Quran', 'Walk', 'Read']]]);
  expect(pressed).not.toHaveBeenCalled();
});

it('held and pulled down, a thing comes out of the row, and says where it would stand', async () => {
  await open([piece('Fajr', 'done', true), { ...piece('Gym', 'open'), moves: true }, piece('Read', 'open'), piece('Dhuhr', 'due', true), piece('Walk', 'open')]);
  await finger([100, 54], 420, [100, 80], [270, 90], 90);
  expect(moved.mock.calls).toEqual([['Gym', 'Dhuhr']]);
  // Put back where it was, or let go of far off, nothing moves
  await finger([100, 54], 420, [100, 80], [270, 90], [100, 90], 90);
  await finger([100, 54], 420, [100, 80], [270, 260], 90);
  expect(moved).toHaveBeenCalledTimes(1);
  expect(opened).not.toHaveBeenCalled();
});

it('held and let go, it opens as a tap does', async () => {
  await open();
  await finger([85, 54], 420);
  expect(opened.mock.calls).toEqual([['Quran']]);
});

it('opened right after it was done, it stays the one that is shown', async () => {
  await open();
  await act_('do');
  await tap(160);
  expect(opened).toHaveBeenCalledWith('Dhuhr');
  await wait(900);
  expect(said()).toBe('Dhuhr, Done. 3 left');
});

it('the last thing of the day: it says so, and there is nothing left to slide or press', async () => {
  await open([piece('Fajr', 'done', true), piece('Quran', 'open')]);
  await act_('do');
  expect(screen.getByText('Everything for today is done')).toBeTruthy();
  expect(screen.getByText('May Allah accept it')).toBeTruthy();
  expect(screen.getByLabelText('All done')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Options/ })).toBeNull();
  expect(bar().props.accessibilityRole).toBeUndefined();
});

it('a finger that only stops the page as it runs on opens nothing', async () => {
  await open();
  PAGE_MOVES.onScroll();
  await tap(6);
  expect(opened).not.toHaveBeenCalled();
  await wait(300);
  await tap(6);
  expect(opened).toHaveBeenCalledTimes(1);
  // A busy phone tells of the page's last move only after the finger came down
  expect(pageRan(Date.now() - 50)).toBe(false);
  PAGE_MOVES.onScroll();
  expect(pageRan(Date.now() - 50)).toBe(true);
  // One that draws a frame only now and then is running until it says that it has stopped
  await wait(300);
  expect(pageRan(Date.now())).toBe(false);
  PAGE_MOVES.onMomentumScrollBegin();
  await wait(300);
  expect(pageRan(Date.now())).toBe(true);
  PAGE_MOVES.onMomentumScrollEnd();
  expect(pageRan(Date.now() - 1)).toBe(true);
  expect(pageRan(Date.now() + 1)).toBe(false);
});
