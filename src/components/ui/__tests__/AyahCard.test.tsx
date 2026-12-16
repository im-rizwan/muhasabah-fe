import { render, screen } from '@testing-library/react-native';
import { colors, radius, ThemeProvider } from '@/theme';
import { AyahCard } from '../AyahCard';

jest.mock('@expo-google-fonts/amiri', () => ({ Amiri_400Regular: 1 }));
jest.mock('@expo-google-fonts/figtree', () => ({ Figtree_400Regular: 1, Figtree_500Medium: 1, Figtree_600SemiBold: 1 }));
jest.mock('@expo-google-fonts/newsreader', () => ({ Newsreader_400Regular: 1, Newsreader_400Regular_Italic: 1, Newsreader_500Medium: 1 }));
jest.mock('@/utils/haptics', () => ({ haptics: { light: jest.fn(), selection: jest.fn() } }));

// Placeholder strings only: the component renders whatever verified text it is given.
const props = {
  arabic: 'ARABIC_FROM_VERIFIED_SOURCE',
  translation: 'Translation from a licensed source.',
  reference: 'Az-Zumar 39:53',
  translator: 'Translation: Sahih International',
};

describe('AyahCard', () => {
  it('renders the Arabic exactly as given, in Amiri, right-aligned and right to left', async () => {
    await render(<AyahCard {...props} />);
    const ar = screen.getByText(props.arabic);
    expect(ar).toHaveStyle({ fontFamily: 'Amiri_400Regular', fontSize: 28, lineHeight: 52, writingDirection: 'rtl', textAlign: 'right' });
    expect(ar).toHaveProp('accessibilityLanguage', 'ar');
    // Never truncated
    expect(ar).not.toHaveProp('numberOfLines');
  });

  it('shows the translation in italic serif and names the translation with the reference', async () => {
    await render(<AyahCard {...props} />);
    expect(screen.getByText(props.translation)).toHaveStyle({ fontFamily: 'Newsreader_400Regular_Italic' });
    expect(screen.getByText('Az-Zumar 39:53 · Translation: Sahih International')).toBeOnTheScreen();
  });

  it('reads Arabic first, then the translation, then the reference', async () => {
    await render(<AyahCard {...props} />);
    const order = screen.getAllByText(/./).map((n) => n.props.children);
    expect(order).toEqual([props.arabic, props.translation, 'Az-Zumar 39:53 · Translation: Sahih International']);
  });

  it('sits on a raised surface with the large radius in either theme', async () => {
    await render(
      <ThemeProvider override="dark">
        <AyahCard {...props} />
      </ThemeProvider>
    );
    const card = screen.getByText(props.arabic).parent!;
    expect(card).toHaveStyle({ backgroundColor: colors.dark.surfaceRaised, borderRadius: radius.lg });
  });
});
