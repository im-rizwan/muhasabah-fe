import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { Rating } from '../Rating';

// expo-font reaches for expo-asset, which jest can't resolve here; fonts don't matter to these tests.
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

describe('Rating', () => {
  it('renders five unchosen choices in a named group, with the end words on the ends', async () => {
    await render(
      <ThemeProvider override="light">
        <Rating label="How present were you?" lowLabel="Distracted" highLabel="Fully present" />
      </ThemeProvider>
    );
    expect(screen.getByLabelText('How present were you?')).toHaveProp('accessibilityRole', 'radiogroup');
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(5);
    radios.forEach((r) => expect(r).not.toBeChecked());
    expect(screen.getByRole('radio', { name: '1, Distracted' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: '3' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: '5, Fully present' })).toBeTruthy();
    // The end words are drawn once for sight and spoken through the choices.
    expect(screen.queryByText('Distracted')).toBeNull();
    expect(screen.getByText('Distracted', { includeHiddenElements: true })).toBeTruthy();
  });

  it('chooses a score when uncontrolled and reports it as a number', async () => {
    const onChange = jest.fn();
    await render(
      <ThemeProvider override="dark">
        <Rating label="How did you sleep?" defaultValue={2} onChange={onChange} />
      </ThemeProvider>
    );
    expect(screen.getByRole('radio', { name: '2' })).toBeChecked();
    await fireEvent.press(screen.getByRole('radio', { name: '4' }));
    expect(onChange).toHaveBeenCalledWith(4);
    expect(screen.getByRole('radio', { name: '4' })).toBeChecked();
    expect(screen.getByRole('radio', { name: '2' })).not.toBeChecked();
  });

  it('follows `value` when controlled and honours max', async () => {
    const onChange = jest.fn();
    await render(
      <ThemeProvider override="light">
        <Rating label="Focus" value={3} max={3} onChange={onChange} />
      </ThemeProvider>
    );
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    await fireEvent.press(screen.getByRole('radio', { name: '1' }));
    expect(onChange).toHaveBeenCalledWith(1);
    expect(screen.getByRole('radio', { name: '3' })).toBeChecked();
  });

  it('does not report a press on the chosen score', async () => {
    const onChange = jest.fn();
    await render(
      <ThemeProvider override="light">
        <Rating label="Focus" defaultValue={5} onChange={onChange} />
      </ThemeProvider>
    );
    await fireEvent.press(screen.getByRole('radio', { name: '5' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('shows nothing chosen when a controlled parent clears the score', async () => {
    const onChange = jest.fn();
    const ui = (value: number | undefined) => (
      <ThemeProvider override="light">
        <Rating label="Khushu" value={value} onChange={onChange} />
      </ThemeProvider>
    );
    const { rerender } = await render(ui(undefined));
    screen.getAllByRole('radio').forEach((r) => expect(r).not.toBeChecked());
    // The tap is reported, but only the parent's value is shown.
    await fireEvent.press(screen.getByRole('radio', { name: '3' }));
    expect(onChange).toHaveBeenCalledWith(3);
    expect(screen.getByRole('radio', { name: '3' })).not.toBeChecked();
    await rerender(ui(3));
    expect(screen.getByRole('radio', { name: '3' })).toBeChecked();
    // "Clear this log": back to nothing, not the last tapped score.
    await rerender(ui(undefined));
    screen.getAllByRole('radio').forEach((r) => expect(r).not.toBeChecked());
  });
});

