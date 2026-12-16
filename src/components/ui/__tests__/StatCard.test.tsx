import { Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { StatCard } from '../StatCard';

// expo-font reaches for expo-asset, which jest can't resolve here; fonts don't matter to these tests.
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

describe('StatCard', () => {
  it('renders the value and label, read together as one element', async () => {
    await render(
      <ThemeProvider override="light">
        <StatCard value="41" label="Days this season" />
      </ThemeProvider>
    );
    expect(screen.getByLabelText('41, Days this season')).toBeTruthy();
    expect(screen.getByText('41', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('Days this season', { includeHiddenElements: true })).toBeTruthy();
  });

  it('adds the note to the spoken summary and shows a string detail under a hairline', async () => {
    await render(
      <ThemeProvider override="dark">
        <StatCard value="23" label="Reflections" note="6 this week" detail="Last one: yesterday after Isha." />
      </ThemeProvider>
    );
    expect(screen.getByLabelText('23, Reflections, 6 this week')).toBeTruthy();
    expect(screen.getByText('6 this week', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('Last one: yesterday after Isha.')).toBeTruthy();
  });

  it('renders a node detail as given', async () => {
    await render(
      <ThemeProvider override="light">
        <StatCard value="12" label="Pages read" detail={<Text>At your own pace.</Text>} />
      </ThemeProvider>
    );
    expect(screen.getByText('At your own pace.')).toBeTruthy();
    expect(screen.queryByText('undefined')).toBeNull();
  });

  it('shows a detail of 0 and drops an empty one', async () => {
    const { rerender } = await render(
      <ThemeProvider override="light">
        <StatCard value="3" label="Fasts" detail={0} />
      </ThemeProvider>
    );
    expect(screen.getByText('0')).toBeTruthy();
    await rerender(
      <ThemeProvider override="light">
        <StatCard value="3" label="Fasts" detail="" />
      </ThemeProvider>
    );
    expect(screen.queryByText('0')).toBeNull();
  });
});
