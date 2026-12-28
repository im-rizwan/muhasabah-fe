import 'react-native-gesture-handler/jestSetup';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Dimensions, Keyboard, StyleSheet, Text, useWindowDimensions } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, buildTheme } from '@/theme';
import { SYSTEM_SHEET_CLOSE_FALLBACK_MS, SystemSheet } from '../SystemSheet';
import type { SheetProps } from '../Sheet';

jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

/**
 * Apple's own sheet (iPhone, iOS 26+), presented by react-native-screens as a
 * formSheet. Jest renders the screens' host views, so these tests read the
 * props the native sheet gets and drive the native events it sends.
 */

/** The presented sheet's native screen, if any. */
function sheetScreen() {
  return screen.queryByTestId('system-sheet-screen') ?? undefined;
}

/** The small stack that presents it (there while the sheet is open or closing). */
function stack() {
  return screen.getByTestId('system-sheet-stack');
}

/** Every host view type rendered. */
function hostTypes(): string[] {
  const types: string[] = [];
  const walk = (n: unknown) => {
    if (!n || typeof n !== 'object') return;
    const node = n as { type: string; children?: unknown[] | null };
    types.push(node.type);
    node.children?.forEach(walk);
  };
  const json = screen.toJSON();
  (Array.isArray(json) ? json : [json]).forEach(walk);
  return types;
}

/** The system reports that a presentation or dismissal has finished. */
async function transitionEnds() {
  await act(async () => fireEvent(stack(), 'finishTransitioning', { nativeEvent: {} }));
}

/** The opening animation finishes. */
const opened = transitionEnds;

function stackCount(): number {
  return screen.queryAllByTestId('system-sheet-stack').length;
}

// An iPhone with a Dynamic Island and home indicator
const METRICS = { frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 59, left: 0, right: 0, bottom: 34 } };

function Harness(props: Partial<SheetProps> & { visible: boolean }) {
  return (
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider override="light">
        <SystemSheet title="Log something else" {...props}>
          <Text>Sheet body</Text>
        </SystemSheet>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('SystemSheet', () => {
  it('renders nothing while closed', async () => {
    await render(<Harness visible={false} onClose={jest.fn()} />);
    expect(stackCount()).toBe(0);
    expect(screen.queryByText('Sheet body')).toBeNull();
  });

  it("presents Apple's sheet sized to its content, with the grabber and swipe to dismiss", async () => {
    await render(<Harness visible onClose={jest.fn()} />);
    const sheet = sheetScreen();
    expect(sheet).toBeDefined();
    expect(sheet?.props).toMatchObject({
      stackPresentation: 'formSheet',
      sheetGrabberVisible: true,
      gestureEnabled: true,
    });
    // fitToContents reaches the native side as the -1 detent
    expect(JSON.stringify(sheet?.props.sheetAllowedDetents)).toMatch(/-1|fitToContents/);
    expect(screen.getByText('Log something else')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Log something else' })).toBeTruthy();
    expect(screen.getByText('Sheet body')).toBeTruthy();
  });

  it('lays its own colour thinly over the system glass', async () => {
    await render(<Harness visible onClose={jest.fn()} />);
    expect(sheetScreen()?.props.style).toMatchObject({ backgroundColor: expect.stringMatching(/^rgba\(.*, 0\.8\)$/) });
  });

  it('paints solid surface-raised for sacred text, never glass', async () => {
    await render(<Harness visible solid onClose={jest.fn()} />);
    const raised = buildTheme('light').colors.surfaceRaised;
    expect(sheetScreen()?.props.style).toMatchObject({ backgroundColor: raised });
  });

  it("can't be swiped away when it has to be answered (no onClose)", async () => {
    await render(<Harness visible />);
    expect(sheetScreen()?.props).toMatchObject({ gestureEnabled: false, sheetGrabberVisible: false });
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
  });

  it('shows a close button whenever it can be dismissed, and it closes', async () => {
    const onClose = jest.fn();
    await render(<Harness visible onClose={onClose} />);
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Close' })));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('dismisses when the caller closes it, and calls onClosed once the system says it has gone', async () => {
    const onClosed = jest.fn();
    const view = await render(<Harness visible onClose={jest.fn()} onClosed={onClosed} />);
    await opened();
    await view.rerender(<Harness visible={false} onClose={jest.fn()} onClosed={onClosed} />);
    // The sheet's screen leaves the stack at once, so the system animates it away
    expect(sheetScreen()).toBeUndefined();
    expect(onClosed).not.toHaveBeenCalled();
    await act(async () => fireEvent(stack(), 'finishTransitioning', { nativeEvent: {} }));
    expect(onClosed).toHaveBeenCalledTimes(1);
    expect(stackCount()).toBe(0);
    // The fallback doesn't call it a second time
    await act(async () => jest.advanceTimersByTime(SYSTEM_SHEET_CLOSE_FALLBACK_MS * 2));
    expect(onClosed).toHaveBeenCalledTimes(1);
  });

  it('still calls onClosed if the system never reports the end of the dismissal', async () => {
    const onClosed = jest.fn();
    const view = await render(<Harness visible onClose={jest.fn()} onClosed={onClosed} />);
    await view.rerender(<Harness visible={false} onClose={jest.fn()} onClosed={onClosed} />);
    await act(async () => jest.advanceTimersByTime(SYSTEM_SHEET_CLOSE_FALLBACK_MS - 1));
    expect(onClosed).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(1));
    expect(onClosed).toHaveBeenCalledTimes(1);
  });

  it('waits for the dismissal when closed before the opening finished', async () => {
    const onClosed = jest.fn();
    const view = await render(<Harness visible onClose={jest.fn()} onClosed={onClosed} />);
    await view.rerender(<Harness visible={false} onClose={jest.fn()} onClosed={onClosed} />);
    // The first end belongs to the opening
    await transitionEnds();
    expect(onClosed).not.toHaveBeenCalled();
    expect(stackCount()).toBe(1);
    await transitionEnds();
    expect(onClosed).toHaveBeenCalledTimes(1);
    expect(stackCount()).toBe(0);
  });

  it('lets touches through to the screen beneath once no sheet is up', async () => {
    const view = await render(<Harness visible onClose={jest.fn()} />);
    expect(stack().props.pointerEvents).toBe('box-none');
    await opened();
    await view.rerender(<Harness visible={false} onClose={jest.fn()} />);
    expect(stack().props.pointerEvents).toBe('none');
  });

  it('ignores a dismissal event for a close the caller asked for', async () => {
    const onClose = jest.fn();
    const view = await render(<Harness visible onClose={onClose} />);
    await opened();
    const sheet = sheetScreen();
    await view.rerender(<Harness visible={false} onClose={onClose} />);
    await act(async () => fireEvent(sheet!, 'dismissed', { nativeEvent: { dismissCount: 1 } }));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('ignores the end of the opening animation', async () => {
    const onClosed = jest.fn();
    await render(<Harness visible onClose={jest.fn()} onClosed={onClosed} />);
    await act(async () => fireEvent(stack(), 'finishTransitioning', { nativeEvent: {} }));
    expect(onClosed).not.toHaveBeenCalled();
    expect(sheetScreen()).toBeDefined();
  });

  it('a swipe down tells the caller, and onClosed follows as soon as the caller closes it', async () => {
    const onClose = jest.fn();
    const onClosed = jest.fn();
    const view = await render(<Harness visible onClose={onClose} onClosed={onClosed} />);
    await opened();
    const sheet = sheetScreen();
    await act(async () => fireEvent(sheet!, 'dismissed', { nativeEvent: { dismissCount: 1 } }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(sheetScreen()).toBeUndefined();
    await view.rerender(<Harness visible={false} onClose={onClose} onClosed={onClosed} />);
    // The system's own animation has already finished
    expect(onClosed).toHaveBeenCalledTimes(1);
    expect(stackCount()).toBe(0);
  });

  it('keeps one presentation while open, and presents a new one when reopened', async () => {
    const view = await render(<Harness visible onClose={jest.fn()} />);
    const first = sheetScreen()?.props.screenId;
    await view.rerender(<Harness visible onClose={jest.fn()} />);
    expect(sheetScreen()?.props.screenId).toBe(first);
    await view.rerender(<Harness visible={false} onClose={jest.fn()} />);
    // Reopened before the system finished closing it
    await view.rerender(<Harness visible onClose={jest.fn()} />);
    const second = sheetScreen()?.props.screenId;
    expect(second).toBeDefined();
    expect(second).not.toBe(first);
  });

  it('scrolls what is taller than the screen, whatever its size', async () => {
    await render(<Harness visible onClose={jest.fn()} />);
    expect(hostTypes()).toContain('RCTScrollView');
    // The view round it stays in the native tree, or the system sheet puts the scroll view over the title
    expect(screen.getByTestId('system-sheet').props.collapsable).toBe(false);
    // Nor may a zIndex put the scroll view first among the sheet's views: the phone sorts them by it
    const parts = screen.getByTestId('system-sheet').children.filter((c) => typeof c !== 'string');
    expect(parts.map((c) => StyleSheet.flatten(c.props.style)?.zIndex)).toEqual(parts.map(() => undefined));
    // Fits its content until then: it never stretches the sheet
    expect(StyleSheet.flatten(screen.getByTestId('system-sheet').props.style).maxHeight).toBeGreaterThan(0);
  });

  it('gets no taller than the keyboard leaves, so its actions stay in sight', async () => {
    const heard: Record<string, (e: object) => void> = {};
    jest.spyOn(Keyboard, 'addListener').mockImplementation(((name: string, f: (e: object) => void) => {
      heard[name] = f;
      return { remove: () => undefined };
    }) as never);
    await render(<Harness visible />);
    const max = () => StyleSheet.flatten(screen.getByTestId('system-sheet').props.style).maxHeight;
    const before = max();
    await act(async () => heard.keyboardWillShow!({ endCoordinates: { height: 380 } }));
    expect(max()).toBe(Dimensions.get('window').height - METRICS.insets.top - 380 - 16);
    await act(async () => heard.keyboardWillHide!({}));
    expect(max()).toBe(before);
  });

  it('lets a large sheet scroll inside, capped at 90% of the screen and below the tallest system sheet', async () => {
    let height = 0;
    function Probe() {
      height = useWindowDimensions().height;
      return null;
    }
    await render(<Probe />);
    await render(<Harness visible onClose={jest.fn()} size="large" />);
    // 90% of the screen, but never past the system's tallest sheet (between the safe areas)
    const expected = Math.min(height * 0.9, height - 59 - 34 - 16);
    expect(screen.getByTestId('system-sheet').props.style).toEqual(expect.arrayContaining([expect.objectContaining({ maxHeight: expected })]));
    expect(hostTypes()).toContain('RCTScrollView');
  });
});
