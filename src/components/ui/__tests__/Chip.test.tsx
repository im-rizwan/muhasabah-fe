import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { Chip } from '../Chip';

// expo-font reaches for expo-asset, which jest can't resolve here; fonts don't matter to these tests.
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

// toBeChecked() only reads checkbox, radio and switch roles; a toggle button carries its state in accessibilityState.
describe('Chip', () => {
  it('renders as an unselected toggle named by its text', async () => {
    await render(
      <ThemeProvider override="light">
        <Chip icon="quran">Read a page</Chip>
      </ThemeProvider>
    );
    const chip = screen.getByRole('togglebutton', { name: 'Read a page' });
    expect(chip).toHaveProp('accessibilityState', expect.objectContaining({ checked: false }));
    expect(screen.getByText('Read a page')).toBeTruthy();
  });

  it('toggles itself when uncontrolled and reports each change', async () => {
    const onChange = jest.fn();
    await render(
      <ThemeProvider override="dark">
        <Chip onChange={onChange}>Walk after Asr</Chip>
      </ThemeProvider>
    );
    const chip = screen.getByRole('togglebutton', { name: 'Walk after Asr' });
    await fireEvent.press(chip);
    expect(onChange).toHaveBeenLastCalledWith(true);
    expect(chip).toHaveProp('accessibilityState', expect.objectContaining({ checked: true }));
    await fireEvent.press(chip);
    expect(onChange).toHaveBeenLastCalledWith(false);
    expect(chip).toHaveProp('accessibilityState', expect.objectContaining({ checked: false }));
  });

  it('starts from defaultSelected and follows `selected` when controlled', async () => {
    const onChange = jest.fn();
    const { rerender } = await render(
      <ThemeProvider override="light">
        <Chip defaultSelected>Call family</Chip>
      </ThemeProvider>
    );
    expect(screen.getByRole('togglebutton', { name: 'Call family' })).toHaveProp('accessibilityState', expect.objectContaining({ checked: true }));

    await rerender(
      <ThemeProvider override="light">
        <Chip selected={false} onChange={onChange}>
          Sleep early
        </Chip>
      </ThemeProvider>
    );
    const chip = screen.getByRole('togglebutton', { name: 'Sleep early' });
    await fireEvent.press(chip);
    expect(onChange).toHaveBeenCalledWith(true);
    expect(chip).toHaveProp('accessibilityState', expect.objectContaining({ checked: false }));
  });

  it('ignores presses when disabled', async () => {
    const onChange = jest.fn();
    await render(
      <ThemeProvider override="light">
        <Chip disabled onChange={onChange}>
          Read a page
        </Chip>
      </ThemeProvider>
    );
    const chip = screen.getByRole('togglebutton', { name: 'Read a page' });
    expect(chip).toBeDisabled();
    await fireEvent.press(chip);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('uses accessibilityLabel when children are not plain text', async () => {
    await render(
      <ThemeProvider override="light">
        <Chip accessibilityLabel="Fast on Monday">{['Fast', ' on Monday']}</Chip>
      </ThemeProvider>
    );
    expect(screen.getByRole('togglebutton', { name: 'Fast on Monday' })).toBeTruthy();
  });
});
