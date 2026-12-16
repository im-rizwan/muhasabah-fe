import { render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { ProgressArc, progressArcLabel } from '../ProgressArc';

// expo-font reaches for expo-asset, which jest can't resolve here; fonts don't matter to these tests.
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

describe('ProgressArc', () => {
  it('is a single image named by its caption and centre text (as on the Quran screens)', async () => {
    await render(
      <ThemeProvider override="light">
        <ProgressArc value={12} max={30} caption="Juz" center="12 of 30" />
      </ThemeProvider>
    );
    const arc = screen.getByRole('image', { name: 'Juz: 12 of 30' });
    expect(arc).toBeTruthy();
    expect(screen.getByText('12 of 30', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('Juz', { includeHiddenElements: true })).toBeTruthy();
  });

  it('defaults the figure to value/max and names it by label', async () => {
    await render(
      <ThemeProvider override="dark">
        <ProgressArc value={4} max={10} label="Adhkar set" />
      </ThemeProvider>
    );
    expect(screen.getByRole('image', { name: 'Adhkar set: 4 of 10' })).toBeTruthy();
    expect(screen.getByText('4/10', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('Adhkar set', { includeHiddenElements: true })).toBeTruthy();
  });

  it('prefers ariaLabel, and clamps value into 0..max', async () => {
    const { rerender } = await render(
      <ThemeProvider override="light">
        <ProgressArc value={40} max={30} ariaLabel="Khatm this Ramadan: complete" />
      </ThemeProvider>
    );
    expect(screen.getByRole('image', { name: 'Khatm this Ramadan: complete' })).toBeTruthy();
    expect(screen.getByText('30/30', { includeHiddenElements: true })).toBeTruthy();

    // A lower value redraws without error (it jumps rather than running backwards).
    await rerender(
      <ThemeProvider override="light">
        <ProgressArc value={-2} max={30} label="Pages" />
      </ThemeProvider>
    );
    expect(screen.getByRole('image', { name: 'Pages: 0 of 30' })).toBeTruthy();
  });

  it('builds the spoken label without a name', () => {
    expect(progressArcLabel({ value: 3, max: 5 })).toBe('3 of 5');
    expect(progressArcLabel({ value: 3, max: 0 })).toBe('1 of 1');
  });
});
