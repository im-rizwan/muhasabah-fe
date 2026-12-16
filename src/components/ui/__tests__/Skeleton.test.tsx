import { render, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { colors, ThemeProvider } from '@/theme';
import { Skeleton } from '../Skeleton';

jest.mock('@expo-google-fonts/amiri', () => ({ Amiri_400Regular: 1 }));
jest.mock('@expo-google-fonts/figtree', () => ({ Figtree_400Regular: 1, Figtree_500Medium: 1, Figtree_600SemiBold: 1 }));
jest.mock('@expo-google-fonts/newsreader', () => ({ Newsreader_400Regular: 1, Newsreader_400Regular_Italic: 1, Newsreader_500Medium: 1 }));
jest.mock('@/utils/haptics', () => ({ haptics: { light: jest.fn(), selection: jest.fn() } }));

describe('Skeleton', () => {
  afterEach(() => jest.restoreAllMocks());

  it('is hidden from assistive tech', async () => {
    await render(<Skeleton testID="sk" />);
    expect(screen.queryByTestId('sk')).toBeNull();
    expect(screen.getByTestId('sk', { includeHiddenElements: true })).toBeOnTheScreen();
  });

  it('defaults to a full-width 16pt line with an 8pt radius', async () => {
    await render(<Skeleton testID="sk" />);
    expect(screen.getByTestId('sk', { includeHiddenElements: true })).toHaveStyle({ width: '100%', height: 16, borderRadius: 8 });
  });

  it('takes width, height and radius, in surface-sunken for the theme', async () => {
    await render(
      <ThemeProvider override="dark">
        <Skeleton testID="sk" width={36} height={36} radius={36} delay={0.2} />
        <Skeleton testID="sk2" width="35%" height={12} radius={6} />
      </ThemeProvider>
    );
    expect(screen.getByTestId('sk', { includeHiddenElements: true })).toHaveStyle({
      width: 36,
      height: 36,
      borderRadius: 36,
      backgroundColor: colors.dark.surfaceSunken,
    });
    expect(screen.getByTestId('sk2', { includeHiddenElements: true })).toHaveStyle({ width: '35%', height: 12 });
  });

  it('hushes from 0.55 opacity, and holds still at full opacity under reduced motion', async () => {
    await render(<Skeleton testID="sk" />);
    expect(screen.getByTestId('sk', { includeHiddenElements: true })).toHaveStyle({ opacity: 0.55 });
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await render(
      <ThemeProvider>
        <Skeleton testID="still" />
      </ThemeProvider>
    );
    await waitFor(() => expect(screen.getByTestId('still', { includeHiddenElements: true })).toHaveStyle({ opacity: 1 }));
  });
});
