import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { DayStrip, type DayStripDay } from '../DayStrip';

// expo-font reaches for expo-asset, which jest can't resolve here; fonts don't matter to these tests.
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

const NAMES = ['Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday', 'Monday'];
const days: DayStripDay[] = NAMES.map((name, i) => ({
  value: 8 + i,
  weekday: name.slice(0, 3),
  date: 8 + i,
  label: `${name} ${8 + i} December`,
  today: i === 6,
}));

describe('DayStrip', () => {
  it('renders seven named days in a radio group, today chosen by default', async () => {
    await render(
      <ThemeProvider override="light">
        <DayStrip days={days} />
      </ThemeProvider>
    );
    expect(screen.getByLabelText('Day')).toHaveProp('accessibilityRole', 'radiogroup');
    expect(screen.getAllByRole('radio')).toHaveLength(7);
    expect(screen.getByRole('radio', { name: 'Monday 14 December' })).toBeChecked();
    expect(screen.getByText('Tue')).toBeTruthy();
    expect(screen.getByText('8')).toBeTruthy();
  });

  it('chooses a day on press when uncontrolled, starting from defaultValue', async () => {
    const onChange = jest.fn();
    await render(
      <ThemeProvider override="dark">
        <DayStrip label="Which day" days={days} defaultValue={12} onChange={onChange} />
      </ThemeProvider>
    );
    expect(screen.getByRole('radio', { name: 'Saturday 12 December' })).toBeChecked();
    await fireEvent.press(screen.getByRole('radio', { name: 'Wednesday 9 December' }));
    expect(onChange).toHaveBeenCalledWith(9);
    expect(screen.getByRole('radio', { name: 'Wednesday 9 December' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Saturday 12 December' })).not.toBeChecked();
  });

  it('follows `value` when controlled and ignores a press on the chosen day', async () => {
    const onChange = jest.fn();
    await render(
      <ThemeProvider override="light">
        <DayStrip days={days} value={10} onChange={onChange} />
      </ThemeProvider>
    );
    await fireEvent.press(screen.getByRole('radio', { name: 'Thursday 10 December' }));
    expect(onChange).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('radio', { name: 'Friday 11 December' }));
    expect(onChange).toHaveBeenCalledWith(11);
    expect(screen.getByRole('radio', { name: 'Thursday 10 December' })).toBeChecked();
  });

  it('falls back to weekday and date for days without a label', async () => {
    await render(
      <ThemeProvider override="light">
        <DayStrip days={[{ value: 'a', weekday: 'Sun', date: '13' }]} />
      </ThemeProvider>
    );
    expect(screen.getByRole('radio', { name: 'Sun 13' })).not.toBeChecked();
  });

  it('shows no day chosen when a controlled parent clears it', async () => {
    const ui = (value: number | undefined) => (
      <ThemeProvider override="light">
        <DayStrip days={days} value={value} onChange={jest.fn()} />
      </ThemeProvider>
    );
    const { rerender } = await render(ui(10));
    await fireEvent.press(screen.getByRole('radio', { name: 'Friday 11 December' }));
    await rerender(ui(undefined));
    screen.getAllByRole('radio').forEach((r) => expect(r).not.toBeChecked());
  });

  it('chooses today once the days arrive after the first render', async () => {
    const ui = (list: DayStripDay[]) => (
      <ThemeProvider override="light">
        <DayStrip days={list} />
      </ThemeProvider>
    );
    const { rerender } = await render(ui([]));
    await rerender(ui(days));
    expect(screen.getByRole('radio', { name: 'Monday 14 December' })).toBeChecked();
  });

  it('falls back to defaultValue when it arrives late, and keeps a chosen day', async () => {
    const ui = (list: DayStripDay[]) => (
      <ThemeProvider override="light">
        <DayStrip days={list} defaultValue={12} />
      </ThemeProvider>
    );
    const { rerender } = await render(ui([]));
    await rerender(ui(days));
    expect(screen.getByRole('radio', { name: 'Saturday 12 December' })).toBeChecked();
    await fireEvent.press(screen.getByRole('radio', { name: 'Tuesday 8 December' }));
    await rerender(ui(days.map((d) => ({ ...d }))));
    expect(screen.getByRole('radio', { name: 'Tuesday 8 December' })).toBeChecked();
  });
});

