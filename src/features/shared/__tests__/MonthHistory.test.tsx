import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/theme';
import { MonthHistory, showingCaption, useMonthPaging } from '../MonthHistory';

jest.mock('@expo-google-fonts/amiri', () => ({ Amiri_400Regular: 1 }));
jest.mock('@expo-google-fonts/figtree', () => ({ Figtree_400Regular: 1, Figtree_500Medium: 1, Figtree_600SemiBold: 1 }));
jest.mock('@expo-google-fonts/newsreader', () => ({ Newsreader_400Regular: 1, Newsreader_400Regular_Italic: 1, Newsreader_500Medium: 1 }));

const now = new Date(2026, 11, 18);
const group = (day: string) => ({ day });

function show(ui: React.ReactElement) {
  return render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
      <ThemeProvider>{ui}</ThemeProvider>
    </SafeAreaProvider>
  );
}

describe('MonthHistory (QR-History)', () => {
  it('says which months are on show', () => {
    expect(showingCaption(['2026-12'])).toBe('Showing December');
    expect(showingCaption(['2026-12', '2026-11'])).toBe('Showing December and November');
    expect(showingCaption(['2026-12', '2026-11', '2026-10'])).toBe('Showing December, November and October');
  });

  it('offers the next month, and shows the caption once more than one month is on show', async () => {
    const onShowNext = jest.fn();
    const { rerender } = await show(<MonthHistory months={['2026-12']} next="2026-11" onShowNext={onShowNext} />);
    expect(screen.queryByText(/^Showing/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Show November' }));
    expect(onShowNext).toHaveBeenCalled();
    await rerender(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
        <ThemeProvider>
          <MonthHistory months={['2026-12', '2026-11']} next={null} onShowNext={onShowNext} />
        </ThemeProvider>
      </SafeAreaProvider>
    );
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Showing December and November')).toBeTruthy();
  });

  it('shows nothing for one month with nothing further', async () => {
    await show(<MonthHistory months={['2026-12']} next={null} onShowNext={() => undefined} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByText(/^Showing/)).toBeNull();
  });
});

describe('useMonthPaging', () => {
  it('starts on this month and goes back to the next month that has anything', async () => {
    const groups = [group('2026-12-17'), group('2026-12-02'), group('2026-10-30'), group('2026-08-01')];
    const { result } = await renderHook(() => useMonthPaging(groups, (g) => g.day, 'earlier', now));
    expect(result.current.shown.map((g) => g.day)).toEqual(['2026-12-17', '2026-12-02']);
    expect(result.current.months).toEqual(['2026-12']);
    expect(result.current.next).toBe('2026-10');
    await act(async () => result.current.showNext());
    expect(result.current.shown.map((g) => g.day)).toEqual(['2026-12-17', '2026-12-02', '2026-10-30']);
    expect(result.current.months).toEqual(['2026-12', '2026-11', '2026-10']);
    expect(result.current.next).toBe('2026-08');
    await act(async () => result.current.showNext());
    expect(result.current.shown).toHaveLength(4);
    expect(result.current.next).toBeNull();
  });

  it('opens on the nearest month with anything when this month has nothing', async () => {
    const { result } = await renderHook(() => useMonthPaging([group('2026-11-20'), group('2026-09-01')], (g) => g.day, 'earlier', now));
    expect(result.current.shown.map((g) => g.day)).toEqual(['2026-11-20']);
    expect(result.current.months).toEqual(['2026-12', '2026-11']);
    expect(result.current.next).toBe('2026-09');
  });

  it('goes ahead, soonest first, and starts again when the direction changes', async () => {
    const ahead = [group('2026-12-19'), group('2027-01-04'), group('2027-03-01')];
    const past = [group('2026-12-01'), group('2026-11-01')];
    const { result, rerender } = await renderHook(({ which }: { which: 'later' | 'earlier' }) => useMonthPaging(which === 'later' ? ahead : past, (g) => g.day, which, now), {
      initialProps: { which: 'later' as 'later' | 'earlier' },
    });
    expect(result.current.shown.map((g) => g.day)).toEqual(['2026-12-19']);
    expect(result.current.next).toBe('2027-01');
    await act(async () => result.current.showNext());
    expect(result.current.months).toEqual(['2026-12', '2027-01']);
    await rerender({ which: 'earlier' });
    expect(result.current.months).toEqual(['2026-12']);
    expect(result.current.next).toBe('2026-11');
  });
});
