import { ScrollView } from 'react-native';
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

  describe('keeping the current tab in view', () => {
    let scrollTo: jest.SpyInstance;
    const layout = (x: number) => ({ nativeEvent: { layout: { x, y: 0, width: 50, height: 44 } } });
    beforeEach(() => {
      scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => undefined);
    });
    afterEach(() => scrollTo.mockRestore());

    it('scrolls to an off-screen current tab once it has laid out, without animation', async () => {
      await render(
        <ThemeProvider override="light">
          <SectionTabs label="Worship" items={parts} value="giving" />
        </ThemeProvider>
      );
      expect(scrollTo).not.toHaveBeenCalled();
      await fireEvent(screen.getByRole('tab', { name: 'Salah' }), 'layout', layout(0));
      expect(scrollTo).not.toHaveBeenCalled();
      await fireEvent(screen.getByRole('tab', { name: 'Giving' }), 'layout', layout(320));
      expect(scrollTo).toHaveBeenCalledTimes(1);
      expect(scrollTo).toHaveBeenLastCalledWith({ x: 304, animated: false });
      // A later relayout of the same tab doesn't scroll again.
      await fireEvent(screen.getByRole('tab', { name: 'Giving' }), 'layout', layout(322));
      expect(scrollTo).toHaveBeenCalledTimes(1);
    });

    it('scrolls when the value changes from outside', async () => {
      const ui = (value: string) => (
        <ThemeProvider override="light">
          <SectionTabs label="Worship" items={parts} value={value} />
        </ThemeProvider>
      );
      const { rerender } = await render(ui('salah'));
      for (const [name, x] of [['Salah', 0], ['Quran', 70], ['Dhikr', 140], ['Fasts', 210], ['Giving', 280]] as const) {
        await fireEvent(screen.getByRole('tab', { name }), 'layout', layout(x));
      }
      scrollTo.mockClear();
      await rerender(ui('giving'));
      expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ x: 264 }));
    });
  });

  it('widens each tab target by half the gap on either side', async () => {
    await render(
      <ThemeProvider override="light">
        <SectionTabs label="Worship" items={parts} />
      </ThemeProvider>
    );
    expect(screen.getByRole('tab', { name: 'Fasts' })).toHaveProp('hitSlop', { left: 10, right: 10 });
  });
});

