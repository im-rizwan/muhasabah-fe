import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { colors, ThemeProvider } from '@/theme';
import { Button } from '../Button';

// expo-font reaches for expo-asset, which jest can't resolve here; fonts don't matter to these tests.
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

const labelColor = (text: string) => StyleSheet.flatten(screen.getByText(text).props.style).color;
const background = (name: string) => StyleSheet.flatten(screen.getByRole('button', { name }).props.style).backgroundColor;

describe('Button', () => {
  it('is a button named by its label and reports presses', async () => {
    const onPress = jest.fn();
    await render(
      <ThemeProvider override="light">
        <Button onPress={onPress}>Save reflection</Button>
      </ThemeProvider>
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Save reflection' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('danger-quiet: danger text with no fill (Remove at the bottom of an edit sheet)', async () => {
    await render(
      <ThemeProvider override="light">
        <Button variant="danger-quiet">Remove</Button>
        <Button variant="quiet">Cancel</Button>
      </ThemeProvider>
    );
    expect(labelColor('Remove')).toBe(colors.light.danger);
    expect(background('Remove')).toBe('transparent');
    expect(labelColor('Cancel')).toBe(colors.light.accent);
  });

  it('danger-quiet follows the theme', async () => {
    await render(
      <ThemeProvider override="dark">
        <Button variant="danger-quiet">Archive</Button>
      </ThemeProvider>
    );
    expect(labelColor('Archive')).toBe(colors.dark.danger);
  });

  it('a disabled one is muted and ignores presses', async () => {
    const onPress = jest.fn();
    await render(
      <ThemeProvider override="light">
        <Button variant="danger-quiet" disabled onPress={onPress}>
          Remove
        </Button>
      </ThemeProvider>
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Remove' }));
    expect(onPress).not.toHaveBeenCalled();
    expect(labelColor('Remove')).toBe(colors.light.inkDisabled);
  });
});
