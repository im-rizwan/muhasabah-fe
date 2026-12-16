import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { Switch } from '../Switch';

// expo-font reaches for expo-asset, which jest can't resolve here; fonts don't matter to these tests.
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

describe('Switch', () => {
  it('renders the label and description as a switch, off by default', async () => {
    await render(
      <ThemeProvider override="light">
        <Switch label="Prayer time reminders" description="A quiet nudge at each prayer time." />
      </ThemeProvider>
    );
    const sw = screen.getByRole('switch', { name: 'Prayer time reminders' });
    expect(sw).not.toBeChecked();
    expect(sw.props.accessibilityHint).toBe('A quiet nudge at each prayer time.');
    expect(screen.getByText('A quiet nudge at each prayer time.')).toBeTruthy();
  });

  it('toggles itself when uncontrolled and reports the new state', async () => {
    const onChange = jest.fn();
    await render(
      <ThemeProvider override="dark">
        <Switch label="Share with family" onChange={onChange} />
      </ThemeProvider>
    );
    const sw = screen.getByRole('switch', { name: 'Share with family' });
    await fireEvent.press(sw);
    expect(onChange).toHaveBeenLastCalledWith(true);
    expect(sw).toBeChecked();
    await fireEvent.press(sw);
    expect(onChange).toHaveBeenLastCalledWith(false);
    expect(sw).not.toBeChecked();
  });

  it('follows `checked` when controlled', async () => {
    const onChange = jest.fn();
    await render(
      <ThemeProvider override="light">
        <Switch label="Reminders" checked onChange={onChange} platform="android" />
      </ThemeProvider>
    );
    const sw = screen.getByRole('switch', { name: 'Reminders' });
    expect(sw).toBeChecked();
    await fireEvent.press(sw);
    expect(onChange).toHaveBeenCalledWith(false);
    // The parent did not change `checked`, so it stays on.
    expect(sw).toBeChecked();
  });

  it('starts from defaultChecked', async () => {
    await render(
      <ThemeProvider override="light">
        <Switch label="Reminders" defaultChecked platform="ios" />
      </ThemeProvider>
    );
    expect(screen.getByRole('switch', { name: 'Reminders' })).toBeChecked();
  });

  it('ignores presses and announces disabled when disabled', async () => {
    const onChange = jest.fn();
    await render(
      <ThemeProvider override="light">
        <Switch label="Reminders" disabled onChange={onChange} />
      </ThemeProvider>
    );
    const sw = screen.getByRole('switch', { name: 'Reminders' });
    expect(sw).toBeDisabled();
    await fireEvent.press(sw);
    expect(onChange).not.toHaveBeenCalled();
    expect(sw).not.toBeChecked();
  });
});
