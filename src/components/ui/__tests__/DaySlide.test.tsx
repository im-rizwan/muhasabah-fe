import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { ThemeProvider } from '@/theme';
import { DaySlide } from '../DaySlide';
import type { PieceState, SlidePiece } from '../day-slide';

const WIDTH = 320;
const piece = (id: string, state: PieceState, prayer = false): SlidePiece => ({
  id, name: id, prayer, state, amount: 0,
  words: { done: 'Done', open: 'When you’re ready', due: 'Now · Not logged yet', later: 'Begins at 6:04 PM', missed: 'Can still be made up' }[state],
  action: state === 'later' ? null : state === 'done' ? `Take back ${id}` : `Do ${id}`,
  options: state === 'later' ? null : `Options for ${id}`,
});
const DAY = [piece('Fajr', 'done', true), piece('Quran', 'open'), piece('Dhuhr', 'due', true), piece('Walk', 'open'), piece('Maghrib', 'later', true)];

const pressed = jest.fn();
const opened = jest.fn();
/** The day as Today holds it: a press does it, or takes it back. */
function Day({ of = DAY }: { of?: SlidePiece[] }) {
  const [pieces, setPieces] = useState(of);
  const left = pieces.filter((p) => p.state !== 'done').length;
  const onPress = (p: SlidePiece) => {
    pressed(p.id);
    setPieces((all) => all.map((x) => (x.id === p.id ? piece(x.id, x.state === 'done' ? 'open' : 'done', x.prayer) : x)));
  };
  return <DaySlide pieces={pieces} onPress={onPress} onOpen={(p) => opened(p.id)} next="Maghrib at 6:04 PM" count={left ? { number: left, words: 'left' } : { number: null, words: 'All done' }} whole={{ title: 'Everything for today is done', words: 'May Allah accept it' }} />;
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
/** A finger's way along the bar: [x, y] each. */
const slide = (...way: [number, number][]) =>
  act(async () =>
    fireGestureHandler(getByGestureTestId('day-slide-pan'), [
      { state: State.BEGAN, x: way[0]![0], absoluteY: way[0]![1] },
      ...way.map(([x, absoluteY]) => ({ state: State.ACTIVE, x, absoluteY })),
      { state: State.END, x: way.at(-1)![0], absoluteY: way.at(-1)![1] },
    ])
  );

const tap = (x: number, y = 54) =>
  act(async () => fireGestureHandler(getByGestureTestId('day-slide-tap'), [{ state: State.BEGAN, x, y }, { state: State.ACTIVE, x, y }, { state: State.END, x, y }]));

beforeEach(() => [pressed, opened].forEach((f) => f.mockClear()));

it('opens on the prayer whose time it is, named, with where it stands', async () => {
  await open();
  expect(screen.getByText('Now · Not logged yet')).toBeTruthy();
  expect(screen.getByText('Maghrib at 6:04 PM')).toBeTruthy();
  expect(screen.getByLabelText('4 left')).toBeTruthy();
  expect(said()).toBe('Dhuhr, Now · Not logged yet. 4 left');
});

it('the round button does it; it is shown a moment, then the next thing takes its place', async () => {
  await open();
  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Do Dhuhr' })));
  expect(pressed).toHaveBeenCalledWith('Dhuhr');
  expect(screen.getByRole('button', { name: 'Take back Dhuhr' })).toBeTruthy();
  // A second press right after it is the same press
  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Take back Dhuhr' })));
  expect(pressed).toHaveBeenCalledTimes(1);
  await wait(900);
  expect(said()).toBe('Walk, When you’re ready. 3 left');
});

it('one screen-reader slider: a swipe moves along the day, a double tap opens it, the button’s act is among its actions, and what can’t be done offers nothing', async () => {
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
  expect(screen.getByRole('button', { name: 'Maghrib. Begins at 6:04 PM' })).toBeDisabled();
  await act_('decrement');
  await act_('activate');
  expect(opened).toHaveBeenCalledWith('Walk');
  expect(pressed).not.toHaveBeenCalled();
  await act_('do');
  expect(pressed).toHaveBeenCalledWith('Walk');
});

it('sliding names each thing it passes; letting go does nothing', async () => {
  await open();
  await slide([160, 300], [100, 300], [4, 302]);
  expect(said()).toBe('Fajr, Done. 4 left');
  expect(pressed).not.toHaveBeenCalled();
  expect(opened).not.toHaveBeenCalled();
});

it('pulling a piece up does it, once; pulling a done one down takes it back', async () => {
  await open();
  await slide([85, 300], [85, 260], [85, 220], [85, 180], [85, 150]);
  expect(pressed.mock.calls).toEqual([['Quran']]);
  await wait(350);
  await slide([85, 300], [85, 340], [85, 380]);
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

it('a finger that goes on to slide or scroll opens nothing', async () => {
  await open();
  await act(async () => fireGestureHandler(getByGestureTestId('day-slide-tap'), [{ state: State.BEGAN, x: 6, y: 54 }, { state: State.FAILED, x: 30, y: 54 }]));
  expect(opened).not.toHaveBeenCalled();
  expect(said()).toBe('Dhuhr, Now · Not logged yet. 4 left');
});

it('opened right after it was done, it stays the one that is shown', async () => {
  await open();
  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Do Dhuhr' })));
  await tap(160);
  expect(opened).toHaveBeenCalledWith('Dhuhr');
  await wait(900);
  expect(said()).toBe('Dhuhr, Done. 3 left');
});

it('the last thing of the day: it says so, and there is nothing left to slide or press', async () => {
  await open([piece('Fajr', 'done', true), piece('Quran', 'open')]);
  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Do Quran' })));
  expect(screen.getByText('Everything for today is done')).toBeTruthy();
  expect(screen.getByText('May Allah accept it')).toBeTruthy();
  expect(screen.getByLabelText('All done')).toBeTruthy();
  expect(screen.queryByTestId('day-slide-do')).toBeNull();
  expect(bar().props.accessibilityRole).toBeUndefined();
});
