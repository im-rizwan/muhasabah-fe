import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { SectionTabs } from '../SectionTabs';

// expo-font reaches for expo-asset, which jest can't resolve here; fonts don't matter to these tests.
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

const parts = [
  { id: 'salah', label: 'Salah' },
  { id: 'quran', label: 'Quran' },
  { id: 'dhikr', label: 'Dhikr' },
  { id: 'fasting', label: 'Fasts' },
  { id: 'giving', label: 'Giving' },
];

describe('SectionTabs', () => {
  it('renders a named tab list with the first tab selected by default', async () => {
    await render(
      <ThemeProvider override="light">
        <SectionTabs label="Worship" items={parts} />
      </ThemeProvider>
    );
    // The scrolling row is a container, not a focusable element, so find it by its label.
    expect(screen.getByLabelText('Worship')).toHaveProp('accessibilityRole', 'tablist');
    expect(screen.getAllByRole('tab')).toHaveLength(5);
    expect(screen.getByRole('tab', { name: 'Salah' })).toBeSelected();
    expect(screen.getByRole('tab', { name: 'Giving' })).not.toBeSelected();
  });

  it('selects a tab on press when uncontrolled, starting from defaultValue', async () => {
    const onChange = jest.fn();
    await render(
      <ThemeProvider override="dark">
        <SectionTabs label="Worship" items={parts} defaultValue="quran" onChange={onChange} />
      </ThemeProvider>
    );
    expect(screen.getByRole('tab', { name: 'Quran' })).toBeSelected();
    await fireEvent.press(screen.getByRole('tab', { name: 'Giving' }));
    expect(onChange).toHaveBeenCalledWith('giving');
    expect(screen.getByRole('tab', { name: 'Giving' })).toBeSelected();
    expect(screen.getByRole('tab', { name: 'Quran' })).not.toBeSelected();
  });

  it('does not report a press on the current tab', async () => {
    const onChange = jest.fn();
    await render(
      <ThemeProvider override="light">
        <SectionTabs label="Worship" items={parts} value="dhikr" onChange={onChange} />
      </ThemeProvider>
    );
    await fireEvent.press(screen.getByRole('tab', { name: 'Dhikr' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('follows `value` when controlled', async () => {
    const onChange = jest.fn();
    const ui = (value: string) => (
      <ThemeProvider override="light">
        <SectionTabs label="Growth" items={parts} value={value} onChange={onChange} />
      </ThemeProvider>
    );
    const { rerender } = await render(ui('salah'));
    await fireEvent.press(screen.getByRole('tab', { name: 'Fasts' }));
    expect(onChange).toHaveBeenCalledWith('fasting');
    expect(screen.getByRole('tab', { name: 'Salah' })).toBeSelected();
    await rerender(ui('fasting'));
    expect(screen.getByRole('tab', { name: 'Fasts' })).toBeSelected();
  });
});
