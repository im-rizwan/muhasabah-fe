import { render, screen } from '@testing-library/react-native';
import { colors, ThemeProvider } from '@/theme';
import { Avatar, initials } from '../Avatar';

jest.mock('@expo-google-fonts/amiri', () => ({ Amiri_400Regular: 1 }));
jest.mock('@expo-google-fonts/figtree', () => ({ Figtree_400Regular: 1, Figtree_500Medium: 1, Figtree_600SemiBold: 1 }));
jest.mock('@expo-google-fonts/newsreader', () => ({ Newsreader_400Regular: 1, Newsreader_400Regular_Italic: 1, Newsreader_500Medium: 1 }));

describe('initials', () => {
  it('takes the first letters of the first two words', () => {
    expect(initials('Āishah Rahman')).toBe('ĀR');
    expect(initials('yusuf ibn ali')).toBe('YI');
    expect(initials('  Maryam  ')).toBe('M');
  });
  it('falls back to a question mark for an empty name', () => {
    expect(initials('')).toBe('?');
    expect(initials('   ')).toBe('?');
  });
});

describe('Avatar', () => {
  it('shows the initials and is hidden from assistive tech without a label', async () => {
    await render(<Avatar name="Āishah Rahman" />);
    expect(screen.queryByRole('image')).toBeNull();
    expect(screen.getByText('ĀR', { includeHiddenElements: true })).toBeOnTheScreen();
  });

  it('is an image with a name when labelled', async () => {
    await render(<Avatar name="Āishah Rahman" label="Āishah Rahman" size="lg" />);
    const img = screen.getByRole('image', { name: 'Āishah Rahman' });
    expect(img).toHaveStyle({ width: 56, height: 56 });
  });

  it('draws each size', async () => {
    await render(
      <>
        <Avatar name="A B" size="sm" label="sm" />
        <Avatar name="A B" label="md" />
      </>
    );
    expect(screen.getByRole('image', { name: 'sm' })).toHaveStyle({ width: 32 });
    expect(screen.getByRole('image', { name: 'md' })).toHaveStyle({ width: 48 });
  });

  it('takes its tone from the theme, light and dark', async () => {
    const { rerender } = await render(
      <ThemeProvider override="light">
        <Avatar name="A" tone="dawn" label="a" />
      </ThemeProvider>
    );
    expect(screen.getByRole('image', { name: 'a' })).toHaveStyle({ backgroundColor: colors.light.dawnSoft });
    await rerender(
      <ThemeProvider override="dark">
        <Avatar name="A" tone="teal" label="a" />
      </ThemeProvider>
    );
    expect(screen.getByRole('image', { name: 'a' })).toHaveStyle({ backgroundColor: colors.dark.accentSoft });
  });
});
