import { fireEvent, render, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';
import { TabBar, TAB_BAR_HEIGHT, type TabBarItem } from '../TabBar';

// expo-font needs expo-asset, which isn't installed for tests; the theme only needs the font names
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('@/utils/haptics', () => ({ haptics: { selection: jest.fn(), light: jest.fn(), land: jest.fn(), pass: jest.fn() } }));

const items: TabBarItem[] = [
  { id: 'today', label: 'Today', icon: 'today' },
  { id: 'worship', label: 'Worship', icon: 'salah' },
  { id: 'growth', label: 'Growth', icon: 'intention' },
  { id: 'rhythm', label: 'Rhythm', icon: 'rhythm' },
];

it('on iOS is a tab bar of buttons with a selected state, with the large content viewer', async () => {
  await render(<TabBar items={items} platform="ios" />);
  expect(screen.getByLabelText('Main')).toHaveProp('accessibilityRole', 'tabbar');
  const tabs = screen.getAllByRole('button');
  expect(tabs).toHaveLength(4);
  expect(screen.getByRole('button', { name: 'Today' })).toHaveProp('accessibilityState', { selected: true });
  expect(screen.getByRole('button', { name: 'Worship' })).toHaveProp('accessibilityState', { selected: false });
  for (const tab of tabs) expect(tab).toHaveProp('accessibilityShowsLargeContentViewer', true);
  expect(screen.getByRole('button', { name: 'Rhythm' })).toHaveProp('accessibilityLargeContentTitle', 'Rhythm');
});

it('on Android renders every tab as a labelled tab in a tablist, the first selected by default', async () => {
  await render(<TabBar items={items} platform="android" />);
  expect(screen.getByLabelText('Main')).toHaveProp('accessibilityRole', 'tablist');
  const tabs = screen.getAllByRole('tab');
  expect(tabs).toHaveLength(4);
  expect(screen.getByRole('tab', { name: 'Today' })).toHaveProp('accessibilityState', { selected: true });
  expect(screen.getByRole('tab', { name: 'Worship' })).toHaveProp('accessibilityState', { selected: false });
});

it('keeps every label visible (no icon-only tabs)', async () => {
  await render(<TabBar items={items} platform="android" />);
  for (const item of items) expect(screen.getByText(item.label)).toBeTruthy();
});

it('is controlled by value and reports presses through onChange', async () => {
  const onChange = jest.fn();
  const { rerender } = await render(<TabBar items={items} platform="android" value="growth" onChange={onChange} />);
  expect(screen.getByRole('tab', { name: 'Growth' })).toHaveProp('accessibilityState', { selected: true });

  await fireEvent.press(screen.getByRole('tab', { name: 'Rhythm' }));
  expect(onChange).toHaveBeenCalledWith('rhythm');
  // Still controlled: nothing changes until the parent passes the new value
  expect(screen.getByRole('tab', { name: 'Growth' })).toHaveProp('accessibilityState', { selected: true });

  await rerender(<TabBar items={items} platform="android" value="rhythm" onChange={onChange} />);
  expect(screen.getByRole('tab', { name: 'Rhythm' })).toHaveProp('accessibilityState', { selected: true });
});

it('selects on press when uncontrolled, starting from defaultValue', async () => {
  await render(<TabBar items={items} platform="android" defaultValue="worship" />);
  expect(screen.getByRole('tab', { name: 'Worship' })).toHaveProp('accessibilityState', { selected: true });
  await fireEvent.press(screen.getByRole('tab', { name: 'Today' }));
  expect(screen.getByRole('tab', { name: 'Today' })).toHaveProp('accessibilityState', { selected: true });
  expect(screen.getByRole('tab', { name: 'Worship' })).toHaveProp('accessibilityState', { selected: false });
});

it('gives every tab at least a 48dp target', async () => {
  await render(<TabBar items={items} platform="android" />);
  for (const tab of screen.getAllByRole('tab')) {
    const style = [tab.props.style].flat(Infinity).reduce((acc, s) => ({ ...acc, ...(s ?? {}) }), {});
    expect(style.minHeight).toBeGreaterThanOrEqual(48);
  }
  expect(TAB_BAR_HEIGHT).toBe(70);
});

it('shows no badges: a tab holds only its icon and label', async () => {
  await render(<TabBar items={items} platform="android" />);
  const tab = screen.getByRole('tab', { name: 'Today' });
  expect(tab.children.length).toBeLessThanOrEqual(2);
});

describe('at large text', () => {
  const before = Dimensions.get('window');
  afterAll(() => Dimensions.set({ window: before }));

  it('grows every label by the same amount, only as far as the longest fits', async () => {
    Dimensions.set({ window: { width: 365, height: 780, scale: 2, fontScale: 2 } });
    const five: TabBarItem[] = [...items, { id: 'plan', label: 'Plan', icon: 'tasks' }];
    await render(<TabBar items={five} platform="android" />);
    const sizes = () => five.map((i) => StyleSheet.flatten(screen.getByText(i.label).props.style).fontSize as number);
    const layout = (width: number) => fireEvent(screen.getByLabelText('Main'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width, height: 70 } } });
    await layout(333);
    expect(new Set(sizes()).size).toBe(1);
    expect(sizes()[0]).toBeGreaterThanOrEqual(12);
    expect(sizes()[0]).toBeLessThan(16);
    // The system must not scale them a second time
    expect(screen.getByText('Plan')).toHaveProp('allowFontScaling', false);
    await layout(700);
    expect(sizes()[0]).toBe(24);
  });
});

describe('the pill behind the open tab', () => {
  const measure = (width: number) => fireEvent(screen.getByLabelText('Main'), 'layout', { nativeEvent: { layout: { width, height: 70, x: 0, y: 0 } } });
  const pill = () => screen.queryByTestId('tab-bar-pill', { includeHiddenElements: true });

  it('is one place wide, and there once the bar has been measured', async () => {
    await render(<TabBar items={items} value="today" platform="android" />);
    expect(pill()).toBeNull();
    // Until then the open tab has its own ground
    expect(StyleSheet.flatten(screen.getByRole('tab', { name: 'Today' }).props.style).backgroundColor).toBeTruthy();
    await measure(358);
    // 358 less the border, the padding and the gaps, in four
    expect(StyleSheet.flatten(pill()!.props.style)).toMatchObject({ width: (358 - 2 - 12 - 6) / 4 });
    expect(StyleSheet.flatten(screen.getByRole('tab', { name: 'Today' }).props.style).backgroundColor).toBeUndefined();
  });

  it('isn’t there when no tab of the bar is open', async () => {
    await render(<TabBar items={items} value="settings" platform="android" />);
    await measure(358);
    expect(pill()).toBeNull();
  });
});
