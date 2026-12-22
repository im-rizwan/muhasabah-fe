import { useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { Stepper, formatStepperValue } from '../Stepper';

// expo-font reaches for expo-asset, which jest can't resolve here; fonts don't matter to these tests.
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

describe('Stepper', () => {
  let announce: jest.SpyInstance;
  beforeEach(() => {
    announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  });
  afterEach(() => announce.mockRestore());

  it('renders the value between named fewer and more buttons, starting at min', async () => {
    await render(
      <ThemeProvider override="light">
        <Stepper label="Verses" />
      </ThemeProvider>
    );
    expect(screen.getByText('0')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Verses, one fewer' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Verses, one more' })).toBeEnabled();
    expect(screen.getByLabelText('Verses: 0')).toBeTruthy();
  });

  it('steps up and down within min and max, and reads the new value out', async () => {
    const onChange = jest.fn();
    await render(
      <ThemeProvider override="dark">
        <Stepper label="Study" defaultValue={15} step={15} min={0} max={30} unit="minute" suffix="min" onChange={onChange} />
      </ThemeProvider>
    );
    expect(screen.getByText('15 min')).toBeTruthy();
    const more = screen.getByRole('button', { name: 'Study, 15 minutes more' });
    const less = screen.getByRole('button', { name: 'Study, 15 minutes less' });

    await fireEvent.press(more);
    expect(onChange).toHaveBeenLastCalledWith(30);
    expect(screen.getByText('30 min')).toBeTruthy();
    expect(announce).toHaveBeenLastCalledWith('30 minutes');
    expect(more).toBeDisabled();

    await fireEvent.press(less);
    await fireEvent.press(less);
    expect(onChange).toHaveBeenLastCalledWith(0);
    expect(less).toBeDisabled();
  });

  it('shows a signed offset with custom words', async () => {
    const onChange = jest.fn();
    await render(
      <ThemeProvider override="light">
        <Stepper label="Fajr adjustment" value={0} min={-15} max={15} unit="minute" suffix="min" lessWord="earlier" moreWord="later" signed onChange={onChange} />
      </ThemeProvider>
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Fajr adjustment, one minute earlier' }));
    expect(onChange).toHaveBeenCalledWith(-1);
    // Controlled: the value stays until the parent changes it.
    expect(screen.getByText('0 min')).toBeTruthy();
    expect(formatStepperValue(5, true, 'min')).toBe('+5 min');
    expect(formatStepperValue(-5, true, 'min')).toBe('−5 min');
  });

  it('speaks the unit in the plural for anything but one', async () => {
    await render(
      <ThemeProvider override="light">
        <Stepper label="Fajr adjustment" defaultValue={9} min={-15} max={15} unit="minute" suffix="min" signed />
      </ThemeProvider>
    );
    expect(screen.getByLabelText('Fajr adjustment: +9 minutes')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Fajr adjustment, one minute more' }));
    expect(announce).toHaveBeenLastCalledWith('+10 minutes');
    await render(
      <ThemeProvider override="light">
        <Stepper label="Offset" defaultValue={1} min={-15} max={15} unit="minute" signed />
      </ThemeProvider>
    );
    expect(screen.getByLabelText('Offset: +1 minute')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Offset, one minute fewer' }));
    expect(announce).toHaveBeenLastCalledWith('0 minutes');
    await fireEvent.press(screen.getByRole('button', { name: 'Offset, one minute fewer' }));
    expect(announce).toHaveBeenLastCalledWith('-1 minute');
  });

  it('takes an irregular plural', async () => {
    await render(
      <ThemeProvider override="light">
        <Stepper label="Charity" defaultValue={2} unit="penny" unitPlural="pence" />
      </ThemeProvider>
    );
    expect(screen.getByLabelText('Charity: 2 pence')).toBeTruthy();
  });

  it('turns both buttons off when disabled', async () => {
    const onChange = jest.fn();
    await render(
      <ThemeProvider override="light">
        <Stepper label="Rakahs" defaultValue={2} disabled onChange={onChange} />
      </ThemeProvider>
    );
    const less = screen.getByRole('button', { name: 'Rakahs, one fewer' });
    const more = screen.getByRole('button', { name: 'Rakahs, one more' });
    expect(less).toBeDisabled();
    expect(more).toBeDisabled();
    await fireEvent.press(more);
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText('2')).toBeTruthy();
  });

  it('takes a typed number, a digit at a time, and never more than max', async () => {
    const onChange = jest.fn();
    function Steps() {
      const [v, setV] = useState(1000);
      return <Stepper label="Steps" typed value={v} max={50000} step={5} onChange={(n) => (onChange(n), setV(n))} />;
    }
    await render(
      <ThemeProvider override="light">
        <Steps />
      </ThemeProvider>
    );
    const field = screen.getByDisplayValue('1000');
    await fireEvent(field, 'focus');
    await fireEvent.changeText(field, '8421');
    expect(onChange).toHaveBeenLastCalledWith(8421);
    await fireEvent.changeText(field, '999999');
    expect(onChange).toHaveBeenLastCalledWith(50000);
    // Emptied: the least it can be, and the field can be typed in again
    await fireEvent.changeText(field, '');
    expect(onChange).toHaveBeenLastCalledWith(0);
    expect(screen.getByDisplayValue('')).toBeTruthy();
    await fireEvent.changeText(field, '6500');
    // + with the keyboard still up: the field shows what will be saved
    await fireEvent.press(screen.getByRole('button', { name: 'Steps, 5 more' }));
    expect(onChange).toHaveBeenLastCalledWith(6505);
    expect(screen.getByDisplayValue('6505')).toBeTruthy();
    // Arabic and Persian number pads, and a decimal
    await fireEvent.changeText(field, '٣٠');
    expect(onChange).toHaveBeenLastCalledWith(30);
    await fireEvent.changeText(field, '۴۵');
    expect(onChange).toHaveBeenLastCalledWith(45);
    await fireEvent.changeText(field, '5.5');
    expect(onChange).toHaveBeenLastCalledWith(5);
  });
});
