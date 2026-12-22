import { render, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo, I18nManager } from 'react-native';
import { ThemeProvider } from '@/theme';
import { arcPoint, DayArc, type DayArcPrayer } from '../DayArc';

jest.mock('@expo-google-fonts/amiri', () => ({ Amiri_400Regular: 1 }));
jest.mock('@expo-google-fonts/figtree', () => ({ Figtree_400Regular: 1, Figtree_500Medium: 1, Figtree_600SemiBold: 1 }));
jest.mock('@expo-google-fonts/newsreader', () => ({ Newsreader_400Regular: 1, Newsreader_400Regular_Italic: 1, Newsreader_500Medium: 1 }));
jest.mock('@/utils/haptics', () => ({ haptics: { light: jest.fn(), selection: jest.fn() } }));

const arc: DayArcPrayer[] = [
  { name: 'Fajr', at: 0, status: 'prayed' },
  { name: 'Dhuhr', at: 0.45, status: 'later' },
  { name: 'Asr', at: 0.68, status: 'open' },
  { name: 'Maghrib', at: 0.9, status: 'upcoming' },
  { name: 'Isha', at: 1, status: 'upcoming' },
];

describe('arcPoint', () => {
  it('runs from Fajr on the left horizon over the top to Isha on the right', () => {
    expect(arcPoint(0)).toEqual([20, 104]);
    expect(arcPoint(1)).toEqual([320, 104]);
    expect(arcPoint(0.5)).toEqual([170, 20]);
    // Out-of-range values stay on the arc
    expect(arcPoint(-1)).toEqual([20, 104]);
    expect(arcPoint(Number.NaN)).toEqual([20, 104]);
  });
});

describe('DayArc', () => {
  afterEach(() => jest.restoreAllMocks());

  it('is one image to assistive tech, named by ariaLabel', async () => {
    await render(<DayArc prayers={arc} now={0.6} title="Asr at 15:42" ariaLabel="The day so far" />);
    expect(screen.getByRole('image', { name: 'The day so far' })).toBeOnTheScreen();
  });

  it('describes the day itself when no ariaLabel is given, never as a warning', async () => {
    await render(<DayArc prayers={arc} now={0.6} title="Asr at 15:42" note="in 1 h 42 min" />);
    expect(
      screen.getByRole('image', {
        name: 'Asr at 15:42, in 1 h 42 min. Fajr, Prayed. Dhuhr, Prayed later. Asr, Log when ready. Maghrib, Upcoming. Isha, Upcoming',
      })
    ).toBeOnTheScreen();
  });

  it('shows what is next and how long until it, and leaves the names to the rows under it', async () => {
    await render(<DayArc prayers={arc} now={0.6} title="Maghrib at 18:04" note="in 12 min" />);
    expect(screen.getByText('Maghrib at 18:04', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByText('in 12 min', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.queryByText('Isha', { includeHiddenElements: true })).toBeNull();
  });

  it('draws the travelled path only once the day has begun', async () => {
    const { rerender } = await render(<DayArc prayers={arc} now={0} />);
    expect(screen.queryByTestId('dayarc-done', { includeHiddenElements: true })).toBeNull();
    await rerender(<DayArc prayers={arc} now={0.3} />);
    expect(screen.getByTestId('dayarc-done', { includeHiddenElements: true })).toBeOnTheScreen();
  });

  it('works with no prayers and no title', async () => {
    await render(<DayArc prayers={[]} now={0.2} />);
    expect(screen.getByRole('image')).toBeOnTheScreen();
  });

  it('pulses the now dot, and stops under reduced motion', async () => {
    await render(<DayArc prayers={arc} now={0.5} />);
    expect(screen.getByTestId('dayarc-pulse', { includeHiddenElements: true })).toBeOnTheScreen();
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await render(
      <ThemeProvider override="dark">
        <DayArc prayers={arc} now={0.5} />
      </ThemeProvider>
    );
    await waitFor(() => expect(screen.queryByTestId('dayarc-pulse', { includeHiddenElements: true })).toBeNull());
  });

  it('runs left to right in an RTL layout too', async () => {
    const rtl = jest.replaceProperty(I18nManager, 'isRTL', true);
    try {
      await render(<DayArc prayers={arc} now={0.5} />);
      expect(screen.getByRole('image')).toHaveStyle({ direction: 'ltr' });
    } finally {
      rtl.restore();
    }
  });

  it('moves the words under the arc once the text is too large to sit inside it', async () => {
    const window = jest.spyOn(jest.requireActual('react-native/Libraries/Utilities/useWindowDimensions') as { default: () => { width: number; height: number; scale: number; fontScale: number } }, 'default');
    const placed = () => screen.getByText('Asr at 15:42', { includeHiddenElements: true }).parent!;
    window.mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 });
    const { rerender } = await render(<DayArc prayers={arc} now={0.5} title="Asr at 15:42" />);
    expect(placed()).toHaveStyle({ position: 'absolute' });
    window.mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 2 });
    await rerender(<DayArc prayers={arc} now={0.51} title="Asr at 15:42" />);
    expect(placed()).not.toHaveStyle({ position: 'absolute' });
  });
});
