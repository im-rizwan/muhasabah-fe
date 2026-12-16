import { render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { BarList, barPercent } from '../BarList';

// expo-font reaches for expo-asset, which jest can't resolve here; fonts don't matter to these tests.
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

const bars = [
  { label: 'Fiqh of prayer', value: 3, display: '3 hr 30 min' },
  { label: 'Tafsir', value: 2, display: '2 hr 45 min' },
  { label: 'Other', value: 0 },
];

describe('BarList', () => {
  it('renders a named list with one element per row, read as label and value', async () => {
    await render(
      <ThemeProvider override="light">
        <BarList label="Time by topic" items={bars} />
      </ThemeProvider>
    );
    expect(screen.getByLabelText('Time by topic')).toHaveProp('accessibilityRole', 'list');
    expect(screen.getByLabelText('Fiqh of prayer, 3 hr 30 min')).toBeTruthy();
    expect(screen.getByLabelText('Tafsir, 2 hr 45 min')).toBeTruthy();
    expect(screen.getByLabelText('Other, 0')).toBeTruthy();
    expect(screen.getByText('3 hr 30 min', { includeHiddenElements: true })).toBeTruthy();
  });

  it('sizes bars against the largest value, or against max when given', async () => {
    const { rerender, toJSON } = await render(
      <ThemeProvider override="dark">
        <BarList items={bars} />
      </ThemeProvider>
    );
    // Bar widths, read from the rendered tree in order.
    const fills = () => JSON.stringify(toJSON()).match(/"width":"\d+%"/g)?.map((w) => w.replace(/\D/g, ''));
    expect(fills()).toEqual(['100', '67', '2']);

    await rerender(
      <ThemeProvider override="dark">
        <BarList items={bars} max={6} />
      </ThemeProvider>
    );
    expect(fills()).toEqual(['50', '33', '2']);
  });

  it('keeps a visible sliver for zero and never overflows a full bar', () => {
    expect(barPercent(0, 10)).toBe(2);
    expect(barPercent(15, 10)).toBe(100);
    expect(barPercent(5, 10)).toBe(50);
  });
});
