import 'react-native-gesture-handler/jestSetup';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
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

function stackCount(): number {
  return screen.queryAllByTestId('system-sheet-stack').length;
}

function Harness(props: Partial<SheetProps> & { visible: boolean }) {
  return (
    <ThemeProvider override="light">
      <SystemSheet title="Log something else" {...props}>
        <Text>Sheet body</Text>
      </SystemSheet>
    </ThemeProvider>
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

  it('leaves the background clear so the system glass shows', async () => {
    await render(<Harness visible onClose={jest.fn()} />);
    expect(sheetScreen()?.props.style).toMatchObject({ backgroundColor: 'transparent' });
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

  it('shows the close button when asked, and it closes', async () => {
    const onClose = jest.fn();
    await render(<Harness visible onClose={onClose} closeButton />);
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Close' })));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('dismisses when the caller closes it, and calls onClosed once the system says it has gone', async () => {
    const onClosed = jest.fn();
    const view = await render(<Harness visible onClose={jest.fn()} onClosed={onClosed} />);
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

  it('fits a content sheet without a scroll view', async () => {
    await render(<Harness visible onClose={jest.fn()} />);
    expect(hostTypes()).not.toContain('RCTScrollView');
  });

  it('lets a large sheet scroll inside, capped at 90% of the screen', async () => {
    await render(<Harness visible onClose={jest.fn()} size="large" />);
    const sheet = screen.getByTestId('system-sheet');
    expect(sheet.props.style).toEqual(expect.arrayContaining([expect.objectContaining({ maxHeight: expect.any(Number) })]));
    expect(hostTypes()).toContain('RCTScrollView');
  });
});
