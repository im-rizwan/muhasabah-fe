import { act, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ApiError } from '@/api/errors';
import { __resetWakeForTests, useServerWake } from '@/api/wake';
import { Notice } from '@/components/ui/Notice';
import { useToastStore } from '@/components/ui/Toast';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { LoadError } from '@/features/growth/shared/LoadError';
import { ThemeProvider } from '@/theme';
import { isWakingError, ServerWakingHost, WAKING_COPY, WAKING_NOTICE } from '../server-waking';

jest.mock('@expo-google-fonts/amiri', () => ({ Amiri_400Regular: 1 }));
jest.mock('@expo-google-fonts/figtree', () => ({ Figtree_400Regular: 1, Figtree_500Medium: 1, Figtree_600SemiBold: 1 }));
jest.mock('@expo-google-fonts/newsreader', () => ({ Newsreader_400Regular: 1, Newsreader_400Regular_Italic: 1, Newsreader_500Medium: 1 }));

let mockPathname = '/sign-in';
jest.mock('expo-router', () => ({ usePathname: () => mockPathname }));

const waking = new ApiError(503, 'SERVER_WAKING', 'The server is still starting');

function show(ui: React.ReactElement) {
  return render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
      <ThemeProvider>{ui}</ThemeProvider>
    </SafeAreaProvider>
  );
}

beforeEach(() => {
  __resetWakeForTests();
  mockPathname = '/sign-in';
  useToastStore.setState({ current: null, anchors: [] });
});

describe('ServerWakingHost', () => {
  it('shows nothing while no request waits on the server', async () => {
    await show(<ServerWakingHost />);
    expect(screen.queryByText(WAKING_COPY.title)).toBeNull();
  });

  it('says it is waking things up, calmly, while a request waits (sign in included)', async () => {
    await show(<ServerWakingHost />);
    await act(async () => useServerWake.setState({ waking: true }));
    expect(screen.getByText(WAKING_COPY.title)).toBeOnTheScreen();
    expect(screen.getByText(WAKING_COPY.body)).toBeOnTheScreen();
    expect(screen.getByLabelText(`${WAKING_COPY.title}. ${WAKING_COPY.body}`)).toBeOnTheScreen();
    await act(async () => useServerWake.setState({ waking: false }));
    expect(screen.queryByText(WAKING_COPY.title)).toBeNull();
  });

  it('leaves the Opening screen to say it in its own words', async () => {
    mockPathname = '/';
    useServerWake.setState({ waking: true });
    await show(<ServerWakingHost />);
    expect(screen.queryByText(WAKING_COPY.title)).toBeNull();
  });

  it('steps aside while a toast shows', async () => {
    useServerWake.setState({ waking: true });
    useToastStore.setState({ current: { id: 1, message: 'Saved' } });
    await show(<ServerWakingHost />);
    expect(screen.queryByText(WAKING_COPY.title)).toBeNull();
  });
});

describe('a request that still found the server starting', () => {
  it('is told apart from other errors', () => {
    expect(isWakingError(waking)).toBe(true);
    expect(isWakingError(new ApiError(503, 'OPERATIONAL_ERROR', 'down'))).toBe(false);
    expect(isWakingError(new Error('x'))).toBe(false);
  });

  it('auth screens say it is still waking, never that something went wrong', async () => {
    const notice = fallbackNotice(waking);
    expect(notice).toMatchObject({ tone: 'neutral', title: WAKING_NOTICE.title });
    await show(<Notice {...notice} />);
    expect(screen.queryByText('Something went wrong on our side')).toBeNull();
    expect(screen.getByText(WAKING_NOTICE.title)).toBeOnTheScreen();
  });

  it('sections say it is still waking, not that Muhasabah couldn’t be reached', async () => {
    const onRetry = jest.fn();
    await show(<LoadError error={waking} onRetry={onRetry} />);
    expect(screen.getByText(WAKING_NOTICE.title)).toBeOnTheScreen();
    expect(screen.queryByText('Couldn’t reach Muhasabah')).toBeNull();
    expect(screen.queryByText('Something went wrong on our side')).toBeNull();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
  });
});
