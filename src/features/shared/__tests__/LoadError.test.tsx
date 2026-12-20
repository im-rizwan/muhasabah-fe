import { fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ApiError } from '@/api/errors';
import { ThemeProvider } from '@/theme';
import { LOAD_ERROR_COPY, LoadError, loadErrorKind, useHeldError } from '../LoadError';
import { WAKING_NOTICE } from '../server-waking';

jest.mock('@expo-google-fonts/amiri', () => ({ Amiri_400Regular: 1 }));
jest.mock('@expo-google-fonts/figtree', () => ({ Figtree_400Regular: 1, Figtree_500Medium: 1, Figtree_600SemiBold: 1 }));
jest.mock('@expo-google-fonts/newsreader', () => ({ Newsreader_400Regular: 1, Newsreader_400Regular_Italic: 1, Newsreader_500Medium: 1 }));

const serverFault = new ApiError(500, 'INTERNAL_ERROR', 'boom');
const network = new ApiError(0, 'NETWORK_ERROR', 'Offline');
const timeout = new ApiError(0, 'TIMEOUT', 'slow');
const waking = new ApiError(503, 'SERVER_WAKING', 'The server is still starting');

function show(ui: React.ReactElement) {
  return render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
      <ThemeProvider>{ui}</ThemeProvider>
    </SafeAreaProvider>
  );
}

/** Never the danger Notice: it is announced as an alert, and nothing is lost here. */
function expectCalm() {
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.queryByText('Something went wrong on our side')).toBeNull();
  expect(screen.queryByText('Couldn’t reach Muhasabah')).toBeNull();
}

describe('LoadError (flows/00: one neutral Notice with Try again, never danger red)', () => {
  it('a server fault: "Couldn’t load <what>" and the design’s words (RH-Error)', async () => {
    const onRetry = jest.fn();
    await show(<LoadError what="these dates" error={serverFault} onRetry={onRetry} />);
    expect(screen.getByText('Couldn’t load these dates')).toBeOnTheScreen();
    expect(screen.getByText('Your entries are safe. This is only about showing them here.')).toBeOnTheScreen();
    expectCalm();
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('keeps each screen’s subject', async () => {
    await show(<LoadError what="prayer times" error={serverFault} onRetry={jest.fn()} />);
    expect(screen.getByText('Couldn’t load prayer times')).toBeOnTheScreen();
  });

  it('an error it can’t read is a load that failed, not a fault to alarm anyone with', async () => {
    await show(<LoadError what="today" error={new Error('x')} onRetry={jest.fn()} />);
    expect(screen.getByText('Couldn’t load today')).toBeOnTheScreen();
    expect(screen.getByText(LOAD_ERROR_COPY.failed)).toBeOnTheScreen();
    expectCalm();
  });

  it('no connection: the same title, and logging still saves on the device', async () => {
    await show(<LoadError what="today" error={network} onRetry={jest.fn()} />);
    expect(screen.getByText('Couldn’t load today')).toBeOnTheScreen();
    expect(screen.getByText(LOAD_ERROR_COPY.offline)).toBeOnTheScreen();
    expectCalm();
  });

  it('a query paused offline has no error: the caller says it is offline', async () => {
    await show(<LoadError what="today" error={null} offline onRetry={jest.fn()} />);
    expect(screen.getByText('Couldn’t load today')).toBeOnTheScreen();
    expect(screen.getByText(LOAD_ERROR_COPY.offline)).toBeOnTheScreen();
  });

  it('a server still waking reads calm, never as an error', async () => {
    const onRetry = jest.fn();
    await show(<LoadError what="today" error={waking} onRetry={onRetry} />);
    expect(screen.getByText(WAKING_NOTICE.title)).toBeOnTheScreen();
    expect(screen.getByText(LOAD_ERROR_COPY.waking)).toBeOnTheScreen();
    expect(screen.queryByText('Couldn’t load today')).toBeNull();
    expectCalm();
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('a caller that names nothing still reads as the same pattern', async () => {
    await show(<LoadError error={serverFault} onRetry={jest.fn()} />);
    expect(screen.getByText('Couldn’t load this')).toBeOnTheScreen();
  });
});

describe('loadErrorKind', () => {
  it('tells the three apart', () => {
    expect(loadErrorKind(waking)).toBe('waking');
    expect(loadErrorKind(waking, true)).toBe('waking');
    expect(loadErrorKind(network)).toBe('offline');
    expect(loadErrorKind(timeout)).toBe('offline');
    expect(loadErrorKind(null, true)).toBe('offline');
    expect(loadErrorKind(serverFault)).toBe('failed');
    expect(loadErrorKind(new ApiError(503, 'OPERATIONAL_ERROR', 'down'))).toBe('failed');
    expect(loadErrorKind(undefined)).toBe('failed');
  });
});

describe('useHeldError', () => {
  it('keeps the last error while the panel shows and Try again clears the query’s error', async () => {
    const { result, rerender } = await renderHook(({ error, showing }: { error: unknown; showing: boolean }) => useHeldError(error, showing), {
      initialProps: { error: network as unknown, showing: true },
    });
    expect(result.current).toBe(network);
    await rerender({ error: null, showing: true });
    expect(result.current).toBe(network);
    await rerender({ error: null, showing: false });
    expect(result.current).toBeNull();
    await rerender({ error: null, showing: true });
    expect(result.current).toBeNull();
  });
});
