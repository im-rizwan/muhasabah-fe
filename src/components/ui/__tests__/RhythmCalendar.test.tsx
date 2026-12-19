import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { RhythmCalendar, RhythmCell, type PresenceLevel } from '../RhythmCalendar';

// expo-font reaches for expo-asset, which jest can't resolve here; fonts don't matter to these tests.
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

const wrap = (ui: React.ReactElement) => <ThemeProvider override="light">{ui}</ThemeProvider>;

describe('RhythmCalendar', () => {
  it('names each day by its index and shade, and ahead days as ahead (as before)', async () => {
    await render(wrap(<RhythmCalendar title="Season" summary="You showed up 2 days." levels={[0, 3, null]} />));
    expect(screen.getByLabelText('Season')).toHaveProp('accessibilityRole', 'list');
    expect(screen.getByLabelText('Day 1: nothing logged')).toBeTruthy();
    expect(screen.getByLabelText('Day 2: a full day')).toBeTruthy();
    expect(screen.getByLabelText('Day 3: ahead')).toBeTruthy();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('puts the first day under its weekday with startOffset, counting indexes from that day', async () => {
    const levels: (PresenceLevel | null)[] = [1, 2, 4];
    const { toJSON } = await render(
      wrap(<RhythmCalendar title="December" summary="s" levels={levels} startOffset={2} dayLabel={(i) => `Day ${i + 10}`} />)
    );
    expect(screen.getByLabelText('Day 10: a light day')).toBeTruthy();
    expect(screen.getByLabelText('Day 12: a deeply present day')).toBeTruthy();
    // One week column: two blanks, three days, two blanks after
    const json = JSON.stringify(toJSON());
    expect((json.match(/"importantForAccessibility":"no"/g) ?? []).length).toBeGreaterThanOrEqual(4);
  });

  it('takes a whole accessible name from describeDay and presses past days only', async () => {
    const onDayPress = jest.fn();
    await render(
      wrap(
        <RhythmCalendar
          title="Week"
          summary="s"
          levels={[2, null]}
          describeDay={(i, level) => (level === null ? `Day ${i}, before you joined` : `Day ${i}: shade ${level}`)}
          onDayPress={onDayPress}
        />
      )
    );
    fireEvent.press(screen.getByRole('button', { name: 'Day 0: shade 2' }));
    expect(onDayPress).toHaveBeenCalledWith(0);
    expect(screen.getByLabelText('Day 1, before you joined')).toHaveProp('accessibilityRole', 'image');
  });

  it('labels week columns for long ranges, hidden from screen readers', async () => {
    await render(wrap(<RhythmCalendar title="Year" summary="s" levels={Array(14).fill(0)} weekLabels={['Jan', null]} />));
    expect(screen.getByText('Jan', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByText('Jan')).toBeNull();
  });
});

describe('RhythmCell', () => {
  it('draws one square at the given size, outlined when ahead', async () => {
    const { toJSON, rerender } = await render(wrap(<RhythmCell level={4} size={24} />));
    expect(JSON.stringify(toJSON())).toContain('"width":24');
    await rerender(wrap(<RhythmCell level={null} size={24} />));
    expect(JSON.stringify(toJSON())).toContain('"borderWidth":1');
  });
});
