import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as ReactNative from 'react-native';
import { AccessibilityInfo, I18nManager } from 'react-native';
import { ThemeProvider } from '@/theme';
import { arcPoint, DayArc, labelSpots, namesStagger, type DayArcPrayer } from '../DayArc';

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

describe('arcPoint and labelSpots', () => {
  it('runs from Fajr on the left horizon over the top to Isha on the right', () => {
    expect(arcPoint(0)).toEqual([20, 104]);
    expect(arcPoint(1)).toEqual([320, 104]);
    expect(arcPoint(0.5)).toEqual([170, 20]);
    // Out-of-range values stay on the arc
    expect(arcPoint(-1)).toEqual([20, 104]);
    expect(arcPoint(Number.NaN)).toEqual([20, 104]);
  });

  it('keeps names at least 15% apart and inside the width', () => {
    const spots = labelSpots(arc.map((p) => p.at));
    for (let i = 1; i < spots.length; i++) expect(spots[i]! - spots[i - 1]!).toBeGreaterThanOrEqual(15 - 1e-9);
    expect(spots[spots.length - 1]).toBeLessThanOrEqual(96);
  });
});

describe('DayArc', () => {
  afterEach(() => jest.restoreAllMocks());

  it('is one image to assistive tech, named by ariaLabel', async () => {
    await render(<DayArc prayers={arc} now={0.6} caption="Next" title="Asr at 15:42" ariaLabel="The day so far" />);
    expect(screen.getByRole('image', { name: 'The day so far' })).toBeOnTheScreen();
  });

  it('describes the day itself when no ariaLabel is given, never as a warning', async () => {
    await render(<DayArc prayers={arc} now={0.6} caption="Next" title="Asr at 15:42" />);
    expect(
      screen.getByRole('image', {
        name: 'Next: Asr at 15:42. Fajr, Prayed. Dhuhr, Prayed later. Asr, Log when ready. Maghrib, Upcoming. Isha, Upcoming',
      })
    ).toBeOnTheScreen();
  });

  it('shows the caption, title and each prayer name', async () => {
    await render(<DayArc prayers={arc} now={0.6} caption="Next" title="Maghrib in 12 min" />);
    for (const t of ['Next', 'Maghrib in 12 min', 'Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']) {
      expect(screen.getByText(t, { includeHiddenElements: true })).toBeOnTheScreen();
    }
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

  it('keeps the arc and its labels left to right in an RTL layout, so names sit under their marks', async () => {
    const rtl = jest.replaceProperty(I18nManager, 'isRTL', true);
    try {
      await render(<DayArc prayers={arc} now={0.5} />);
      // React Native swaps `left` in RTL but not the SVG's geometry: the whole arc is held LTR.
      expect(screen.getByRole('image')).toHaveStyle({ direction: 'ltr' });
      const fajr = screen.getByText('Fajr', { includeHiddenElements: true }).parent!;
      expect(fajr).toHaveStyle({ left: `${labelSpots(arc.map((p) => p.at))[0]}%` });
    } finally {
      rtl.restore();
    }
  });

  it('lets the labels grow with the text size instead of clipping them', async () => {
    jest.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 2 });
    await render(<DayArc prayers={arc} now={0.5} />);
    const maghrib = screen.getByText('Maghrib', { includeHiddenElements: true });
    const box = maghrib.parent!;
    // The 72pt box doubles at twice the text size, still centred on its spot.
    expect(box).toHaveStyle({ width: 144, marginLeft: -72 });
    const row = box.parent!;
    expect(row).toHaveStyle({ height: 18 });
    await fireEvent(box, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 144, height: 34 } } });
    expect(row).toHaveStyle({ height: 34 });
  });
});


it('never staggers the names on the phone (the web’s 320px windows only)', () => {
  expect(namesStagger(216)).toBe(false);
});
