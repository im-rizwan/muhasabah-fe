import { render, screen, userEvent } from '@testing-library/react-native';
import { Text } from 'react-native';
import { buildTheme, colors, ThemeProvider } from '@/theme';
import { bannerTones, ReturnBanner } from '../ReturnBanner';

jest.mock('@expo-google-fonts/amiri', () => ({ Amiri_400Regular: 1 }));
jest.mock('@expo-google-fonts/figtree', () => ({ Figtree_400Regular: 1, Figtree_500Medium: 1, Figtree_600SemiBold: 1 }));
jest.mock('@expo-google-fonts/newsreader', () => ({ Newsreader_400Regular: 1, Newsreader_400Regular_Italic: 1, Newsreader_500Medium: 1 }));
jest.mock('@/utils/haptics', () => ({ haptics: { light: jest.fn(), selection: jest.fn() } }));

/** The banner's own view: a summary region, which is not itself a focusable element. */
const banner = () => {
  const found = screen.container.queryAll((n) => n.props.accessibilityRole === 'summary');
  expect(found).toHaveLength(1);
  return found[0]!;
};

describe('ReturnBanner', () => {
  it('welcomes back with a title, a body and one primary step', async () => {
    const onAction = jest.fn();
    await render(
      <ReturnBanner tone="return" title="Welcome back" actionLabel="Log Dhuhr" onAction={onAction}>
        There is nothing to catch up on. Begin wherever you are.
      </ReturnBanner>
    );
    expect(screen.getByRole('header', { name: 'Welcome back' })).toBeOnTheScreen();
    expect(screen.getByText('There is nothing to catch up on. Begin wherever you are.')).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('button', { name: 'Log Dhuhr' }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('is a polite summary region that fills its width', async () => {
    await render(<ReturnBanner title="Welcome back." />);
    expect(banner()).toHaveProp('accessibilityLiveRegion', 'polite');
    expect(banner()).toHaveStyle({ alignSelf: 'stretch' });
  });

  it('offers Dismiss only when onDismiss is given', async () => {
    const onDismiss = jest.fn();
    const { rerender } = await render(<ReturnBanner title="It’s Jumu’ah" tone="sacred" />);
    expect(screen.queryByRole('button', { name: 'Dismiss' })).toBeNull();
    await rerender(<ReturnBanner title="It’s Jumu’ah" tone="sacred" onDismiss={onDismiss} />);
    await userEvent.press(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('takes a custom action element in place of the button', async () => {
    await render(<ReturnBanner title="Note" tone="neutral" actionLabel="Ignored" action={<Text>Own action</Text>} />);
    expect(screen.getByText('Own action')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Ignored' })).toBeNull();
  });

  it('uses dawn for sacred time and a lined surface for neutral, in both themes', async () => {
    const { rerender } = await render(
      <ThemeProvider override="light">
        <ReturnBanner title="It’s Jumu’ah" tone="sacred" />
      </ThemeProvider>
    );
    expect(banner()).toHaveStyle({ backgroundColor: colors.light.dawnSoft });
    await rerender(
      <ThemeProvider override="dark">
        <ReturnBanner title="Note" tone="neutral" />
      </ThemeProvider>
    );
    expect(banner()).toHaveStyle({ backgroundColor: colors.dark.surface, borderColor: colors.dark.line });
    await rerender(
      <ThemeProvider override="dark">
        <ReturnBanner title="Welcome back" />
      </ThemeProvider>
    );
    expect(banner()).toHaveStyle({ backgroundColor: colors.dark.accentSoft });
  });

  it('renders text with numbers and names in it without crashing', async () => {
    const name = 'Yusuf';
    const days = 2;
    await render(
      <ReturnBanner title="Welcome back">
        Hi {name}, it has been {days} days.
      </ReturnBanner>
    );
    expect(screen.getByText('Hi Yusuf, it has been 2 days.')).toBeOnTheScreen();
  });

  it('gives Dismiss a pressed look that differs from every tone’s background', () => {
    for (const scheme of ['light', 'dark'] as const) {
      const theme = buildTheme(scheme);
      for (const tone of ['return', 'sacred', 'neutral'] as const) {
        const t = bannerTones(theme, tone);
        expect(t.pressed).not.toBe(t.bg);
      }
    }
  });
});
