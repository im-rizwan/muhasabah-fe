import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { Chip } from '@/components/ui/Chip';
import { DayStrip } from '@/components/ui/DayStrip';
import { Rating } from '@/components/ui/Rating';
import { SectionTabs } from '@/components/ui/SectionTabs';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { TabBar } from '@/components/ui/TabBar';
import { haptics } from '@/utils/haptics';
import { GlideRow } from '../GlideRow';

jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('@/utils/haptics', () => ({ haptics: { pass: jest.fn(), land: jest.fn(), selection: jest.fn(), light: jest.fn() } }));

const felt = haptics as unknown as { pass: jest.Mock; land: jest.Mock };
const manager = { activate: jest.fn(), fail: jest.fn(), end: jest.fn(), begin: jest.fn() };
type Touch = (e: object, m: typeof manager) => void;

/** One finger along the points, as the phone tells of it. */
async function finger(id: string, points: readonly (readonly [number, number])[], lifts = true) {
  await act(async () => {
    const { onTouchesDown, onTouchesMove, onTouchesUp, onTouchesCancelled } = (getByGestureTestId(id) as unknown as { handlers: Record<string, Touch> }).handlers;
    const e = ([x, y]: readonly [number, number]) => ({ changedTouches: [{ id: 1, x, y, absoluteX: x + 40, absoluteY: y }] });
    onTouchesDown!(e(points[0]!), manager);
    for (const p of points.slice(1)) onTouchesMove!(e(p), manager);
    (lifts ? onTouchesUp! : onTouchesCancelled!)(e(points.at(-1)!), manager);
  });
}
const line = (a: number, b: number, y: number, n = 16) => Array.from({ length: n + 1 }, (_, i) => [a + ((b - a) * i) / n, y] as const);
const layout = (width: number, height: number, x = 0, y = 0) => ({ nativeEvent: { layout: { x, y, width, height } } });
beforeEach(() => jest.clearAllMocks());

describe('the tab bar', () => {
  const items = [
    { id: 'today', label: 'Today', icon: 'today' },
    { id: 'plan', label: 'Plan', icon: 'tasks' },
    { id: 'worship', label: 'Worship', icon: 'salah' },
    { id: 'rhythm', label: 'Rhythm', icon: 'rhythm' },
  ] as const;
  const onChange = jest.fn();
  const bar = async (value = 'today') => {
    await render(<TabBar items={[...items]} platform="android" value={value} onChange={onChange} />);
    await fireEvent(screen.getByLabelText('Main'), 'layout', layout(280, 70));
  };

  it('opens the page it is let go on, once, with a tick for each passed and a clear one at the end', async () => {
    await bar();
    await finger('tab-bar-glide', line(38, 240, 34));
    expect(onChange.mock.calls).toEqual([['rhythm']]);
    expect(felt.pass).toHaveBeenCalledTimes(3);
    expect(felt.land).toHaveBeenCalledTimes(1);
    expect(manager.activate).toHaveBeenCalledTimes(1);
  });

  it('let go where it began, off the bar, or taken by the phone: nothing opens', async () => {
    await bar();
    await finger('tab-bar-glide', [...line(38, 240, 34), ...line(240, 38, 34)]);
    await finger('tab-bar-glide', [...line(38, 170, 34), [170, -90]]);
    await finger('tab-bar-glide', line(38, 240, 34), false);
    await finger('tab-bar-glide', [...line(38, 240, 34), [330, 34]]);
    expect(onChange).not.toHaveBeenCalled();
    expect(felt.land).not.toHaveBeenCalled();
  });

  it('a quick finger opens the one it lifts from, also where it was not heard on the way', async () => {
    await bar();
    await act(async () => {
      const { onTouchesDown, onTouchesMove, onTouchesUp } = (getByGestureTestId('tab-bar-glide') as unknown as { handlers: Record<string, Touch> }).handlers;
      const e = (x: number) => ({ changedTouches: [{ id: 1, x, y: 34, absoluteX: x + 40, absoluteY: 34 }] });
      onTouchesDown!(e(38), manager);
      onTouchesMove!(e(60), manager);
      onTouchesUp!(e(240), manager);
    });
    expect(onChange.mock.calls).toEqual([['rhythm']]);
  });

  it('a press opens its page and is felt, on Android too', async () => {
    await bar();
    await fireEvent.press(screen.getByRole('tab', { name: 'Worship' }));
    expect(onChange.mock.calls).toEqual([['worship']]);
    expect(felt.land).toHaveBeenCalledTimes(1);
  });

  it('the click a browser sends after a glide is not a press', async () => {
    await bar();
    await finger('tab-bar-glide', line(38, 50, 34));
    await fireEvent.press(screen.getByRole('tab', { name: 'Today' }));
    expect(onChange).not.toHaveBeenCalled();
  });
});

it('a segmented control changes where it is let go, and goes back when its choice is refused', async () => {
  const onChange = jest.fn();
  const options = ['a', 'b', 'c'].map((value) => ({ value, label: value }));
  await render(<SegmentedControl block label="Which" options={options} value="a" onChange={onChange} />);
  await fireEvent(screen.getByLabelText('Which'), 'layout', layout(300, 44));
  await finger('segmented-glide', line(40, 150, 20));
  expect(onChange.mock.calls).toEqual([['b']]);
  expect(screen.getByRole('radio', { name: 'a' })).toBeChecked();
  expect(screen.getByTestId('segmented-thumb', { includeHiddenElements: true })).toBeTruthy();
});

it('section tabs change where they are let go', async () => {
  const onChange = jest.fn();
  await render(<SectionTabs label="Plan" items={['one', 'two', 'three'].map((id) => ({ id, label: id }))} value="one" onChange={onChange} />);
  for (const [i, name] of ['one', 'two', 'three'].entries()) await fireEvent(screen.getByRole('tab', { name }), 'layout', layout(60, 44, i * 80));
  await finger('section-tabs-glide', line(30, 190, 20));
  expect(onChange.mock.calls).toEqual([['three']]);
});

it('days and ratings do too, also from nothing chosen', async () => {
  const day = jest.fn();
  const rate = jest.fn();
  await render(<DayStrip days={[1, 2, 3].map((n) => ({ value: n, weekday: 'Mon', date: n }))} places={7} value={3} onChange={day} />);
  await fireEvent(screen.getByLabelText('Day'), 'layout', layout(346, 64));
  // Four empty places, then the three days
  await finger('day-strip-glide', line(320, 225, 30));
  expect(day.mock.calls).toEqual([[1]]);
  await screen.unmount();
  await render(<Rating label="How" value={undefined} onChange={rate} />);
  await fireEvent(screen.getByLabelText('How'), 'layout', layout(332, 48));
  await finger('rating-glide', line(20, 240, 24));
  expect(rate.mock.calls).toEqual([[4]]);
});

describe('a row of chips', () => {
  const opened = jest.fn();
  function Three({ start = 'a' }: { start?: string }) {
    const [on, setOn] = useState(start);
    return (
      <GlideRow label="Which">
        {['a', 'b', 'c'].map((c) => (
          <Chip key={c} selected={on === c} onChange={() => setOn(c)}>
            {c}
          </Chip>
        ))}
        <Chip opens selected={false} onChange={opened}>
          More
        </Chip>
      </GlideRow>
    );
  }
  const measured = async () => {
    // Two in a line
    for (const [i, name] of ['a', 'b', 'c', 'More'].entries()) await fireEvent(screen.getByRole('togglebutton', { name }), 'layout', layout(80, 36, (i % 2) * 90, Math.floor(i / 2) * 46));
  };

  it('chooses the one it is let go on, also in the next line', async () => {
    await render(<Three />);
    await measured();
    await finger('glide-row', [...line(40, 130, 18), [60, 60]]);
    const state = (name: string) => screen.getByRole('togglebutton', { name }).props.accessibilityState.checked;
    expect([state('a'), state('b'), state('c')]).toEqual([false, false, true]);
    expect(felt.land).toHaveBeenCalledTimes(1);
  });

  it('never opens what a chip opens', async () => {
    await render(<Three />);
    await measured();
    await finger('glide-row', [...line(40, 130, 18), [150, 78]]);
    expect(opened).not.toHaveBeenCalled();
    // A browser's click after the finger is over by now
    await act(() => new Promise((r) => setTimeout(r, 100)));
    await fireEvent.press(screen.getByRole('togglebutton', { name: 'More' }));
    expect(opened).toHaveBeenCalledTimes(1);
  });

  it('a chip outside a row is as it was', async () => {
    await render(<Chip>Alone</Chip>);
    await fireEvent.press(screen.getByRole('togglebutton', { name: 'Alone' }));
    expect(felt.land).not.toHaveBeenCalled();
    expect(StyleSheet.flatten(screen.getByRole('togglebutton', { name: 'Alone' }).props.style).borderWidth).toBe(1);
  });
});
