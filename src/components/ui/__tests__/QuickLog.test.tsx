import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { QuickLog, type QuickLogItem } from '../QuickLog';

// expo-font reaches for expo-asset, which jest can't resolve here; fonts don't matter to these tests.
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

// The Today screen's tiles, which carry no ids.
const quick: QuickLogItem[] = [
  { icon: 'quran', label: 'Quran' },
  { icon: 'dhikr', label: 'Dhikr' },
  { icon: 'fasting', label: 'Fast' },
  { icon: 'charity', label: 'Charity' },
  { icon: 'learn', label: 'Study' },
  { icon: 'fitness', label: 'Move' },
  { icon: 'sleep', label: 'Sleep' },
  { icon: 'more', label: 'More' },
];

describe('QuickLog', () => {
  it('renders a named group with one button per tile', async () => {
    await render(
      <ThemeProvider override="light">
        <QuickLog label="Log something" items={quick} />
      </ThemeProvider>
    );
    expect(screen.getByLabelText('Log something')).toHaveProp('role', 'group');
    expect(screen.getAllByRole('button')).toHaveLength(8);
    expect(screen.getByRole('button', { name: 'Quran' })).toBeEnabled();
    expect(screen.getByText('Sleep')).toBeTruthy();
  });

  it('calls onSelect with the label when a tile has no id', async () => {
    const onSelect = jest.fn();
    await render(
      <ThemeProvider override="dark">
        <QuickLog label="Log something" items={quick} onSelect={onSelect} />
      </ThemeProvider>
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Move' }));
    expect(onSelect).toHaveBeenCalledWith('Move');
  });

  it('calls onSelect with the id when given, and lays tiles out by columns', async () => {
    const onSelect = jest.fn();
    const { toJSON } = await render(
      <ThemeProvider override="light">
        <QuickLog
          label="Log for your health"
          columns={3}
          items={[
            { id: 'sleep', icon: 'sleep', label: 'Sleep' },
            { id: 'move', icon: 'fitness', label: 'Move' },
            { id: 'food', icon: 'health', label: 'Food' },
            { id: 'fitrah', icon: 'check', label: 'Fitrah' },
          ]}
          onSelect={onSelect}
        />
      </ThemeProvider>
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Fitrah' }));
    expect(onSelect).toHaveBeenCalledWith('fitrah');
    // Two rows of three: the second row pads with two empty cells.
    const grid = toJSON() as { children: unknown[] } | null;
    expect(grid?.children).toHaveLength(2);
  });
});
