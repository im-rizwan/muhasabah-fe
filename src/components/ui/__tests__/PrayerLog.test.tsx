import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { render, screen, userEvent } from '@testing-library/react-native';
import { colors, ThemeProvider } from '@/theme';
import { withAlpha } from '@/utils/color';
import { nextPrayerStatus, PrayerLog, type PrayerLogItem, type PrayerStatus } from '../PrayerLog';

jest.mock('@expo-google-fonts/amiri', () => ({ Amiri_400Regular: 1 }));
jest.mock('@expo-google-fonts/figtree', () => ({ Figtree_400Regular: 1, Figtree_500Medium: 1, Figtree_600SemiBold: 1 }));
jest.mock('@expo-google-fonts/newsreader', () => ({ Newsreader_400Regular: 1, Newsreader_400Regular_Italic: 1, Newsreader_500Medium: 1 }));
jest.mock('@/utils/haptics', () => ({ haptics: { light: jest.fn(), selection: jest.fn() } }));

const day: PrayerLogItem[] = [
  { name: 'Fajr', arabic: 'الفجر', time: '05:12', status: 'prayed' },
  { name: 'Dhuhr', time: '12:33', status: 'later' },
  { name: 'Asr', time: '15:42', status: 'missed' },
  { name: 'Maghrib', time: '18:01', status: 'open' },
  { name: 'Isha', time: '19:30', status: 'upcoming' },
];

const noop = () => undefined;

/** A screen as flows/04 has it: an optimistic update on tap, rolled back when the save fails. */
function Screen({ save }: { save: (i: number, status: PrayerStatus) => void }) {
  const [prayers, setPrayers] = useState(day);
  const [before, setBefore] = useState<PrayerLogItem[] | null>(null);
  return (
    <>
      <PrayerLog
        prayers={prayers}
        onChange={(i, status) => {
          setBefore(prayers);
          setPrayers(prayers.map((p, j) => (j === i ? { ...p, status } : p)));
          save(i, status);
        }}
      />
      {/* Stands in for the mutation's onError. */}
      <Pressable accessibilityRole="button" onPress={() => before && setPrayers(before)}>
        <Text>Save failed</Text>
      </Pressable>
    </>
  );
}

describe('nextPrayerStatus', () => {
  it('cycles Log when ready → Prayed → Prayed later → Not prayed, then the logged three', () => {
    expect(nextPrayerStatus('open')).toBe('prayed');
    expect(nextPrayerStatus('prayed')).toBe('later');
    expect(nextPrayerStatus('later')).toBe('missed');
    expect(nextPrayerStatus('missed')).toBe('prayed');
    expect(nextPrayerStatus('madeUp')).toBe('missed');
    expect(nextPrayerStatus('upcoming')).toBe('upcoming');
  });
});

describe('PrayerLog', () => {
  it('is a named list with a word for every state', async () => {
    await render(<PrayerLog prayers={day} />);
    expect(screen.getByLabelText('Salah today')).toHaveProp('accessibilityRole', 'list');
    for (const word of ['Prayed', 'Prayed later', 'Not prayed · make up when you can', 'Log when ready', 'Upcoming']) {
      expect(screen.getByText(word)).toBeOnTheScreen();
    }
    expect(screen.getByText('05:12')).toBeOnTheScreen();
  });

  it('takes a list label for past days', async () => {
    await render(<PrayerLog prayers={day} label="Salah on Saturday 12 December" />);
    expect(screen.getByLabelText('Salah on Saturday 12 December')).toHaveProp('accessibilityRole', 'list');
  });

  it('announces prayer, state and action on each circle', async () => {
    await render(<PrayerLog prayers={day} onChange={noop} />);
    expect(screen.getByRole('button', { name: 'Fajr: Prayed. Change' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Asr: Not prayed, make up when you can. Change' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Isha: Upcoming' })).toBeDisabled();
  });

  it('shows the Arabic name as Arabic', async () => {
    await render(<PrayerLog prayers={day} />);
    const ar = screen.getByText('الفجر');
    expect(ar).toHaveProp('accessibilityLanguage', 'ar');
    expect(ar).toHaveStyle({ fontFamily: 'Amiri_400Regular', writingDirection: 'rtl' });
  });

  it('reports the next status on tap and shows only what the parent passes', async () => {
    const onChange = jest.fn();
    await render(<PrayerLog prayers={day} onChange={onChange} />);
    await userEvent.press(screen.getByRole('button', { name: 'Maghrib: Log when ready. Change' }));
    expect(onChange).toHaveBeenLastCalledWith(3, 'prayed');
    // The parent hasn't taken the tap, so the circle still shows its status.
    expect(screen.getByRole('button', { name: 'Maghrib: Log when ready. Change' })).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('button', { name: 'Dhuhr: Prayed later. Change' }));
    expect(onChange).toHaveBeenLastCalledWith(1, 'missed');
    await userEvent.press(screen.getByRole('button', { name: 'Asr: Not prayed, make up when you can. Change' }));
    expect(onChange).toHaveBeenLastCalledWith(2, 'prayed');
    await userEvent.press(screen.getByRole('button', { name: 'Fajr: Prayed. Change' }));
    expect(onChange).toHaveBeenLastCalledWith(0, 'later');
    expect(onChange).toHaveBeenCalledTimes(4);
  });

  it('cycles as the parent applies each tap', async () => {
    const save = jest.fn();
    await render(<Screen save={save} />);
    await userEvent.press(screen.getByRole('button', { name: 'Maghrib: Log when ready. Change' }));
    await userEvent.press(screen.getByRole('button', { name: 'Maghrib: Prayed. Change' }));
    await userEvent.press(screen.getByRole('button', { name: 'Maghrib: Prayed later. Change' }));
    expect(screen.getByRole('button', { name: 'Maghrib: Not prayed, make up when you can. Change' })).toBeOnTheScreen();
    expect(save.mock.calls).toEqual([
      [3, 'prayed'],
      [3, 'later'],
      [3, 'missed'],
    ]);
  });

  it('shows the old status again when the parent rolls back a failed save', async () => {
    await render(<Screen save={noop} />);
    await userEvent.press(screen.getByRole('button', { name: 'Asr: Not prayed, make up when you can. Change' }));
    expect(screen.getByRole('button', { name: 'Asr: Prayed. Change' })).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('button', { name: 'Save failed' }));
    expect(screen.getByRole('button', { name: 'Asr: Not prayed, make up when you can. Change' })).toBeOnTheScreen();
  });

  it('is read-only without onChange: no button on the circle and no "Change"', async () => {
    await render(<PrayerLog prayers={day} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByLabelText('Fajr: Prayed')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Fajr: Prayed. Change')).toBeNull();
  });

  it('never logs an upcoming prayer', async () => {
    const onChange = jest.fn();
    const onRowPress = jest.fn();
    await render(<PrayerLog prayers={day} onChange={onChange} onRowPress={onRowPress} />);
    await userEvent.press(screen.getByRole('button', { name: 'Isha: Upcoming' }));
    await userEvent.press(screen.getByRole('button', { name: 'Isha, 19:30, Upcoming' }));
    expect(onChange).not.toHaveBeenCalled();
    expect(onRowPress).not.toHaveBeenCalled();
  });

  it('opens details from the row, separately from the circle', async () => {
    const onChange = jest.fn();
    const onRowPress = jest.fn();
    await render(<PrayerLog prayers={day} onChange={onChange} onRowPress={onRowPress} />);
    const row = screen.getByRole('button', { name: 'Dhuhr, 12:33, Prayed later' });
    expect(row).toHaveProp('accessibilityHint', 'Opens the details');
    await userEvent.press(row);
    expect(onRowPress).toHaveBeenCalledWith(1);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('has no row button without onRowPress', async () => {
    await render(<PrayerLog prayers={day} onChange={noop} />);
    expect(screen.queryByRole('button', { name: 'Dhuhr, 12:33, Prayed later' })).toBeNull();
    expect(screen.getAllByRole('button')).toHaveLength(5);
  });

  it('draws an upcoming circle quieter than an open one, but not as a bare hairline', async () => {
    type Node = ReturnType<typeof screen.getByRole>;
    const ring = (node: Node): string | undefined => {
      const own = StyleSheet.flatten(node.props.style)?.borderColor;
      if (typeof own === 'string') return own;
      for (const child of node.children) {
        const found = typeof child === 'string' ? undefined : ring(child as Node);
        if (found) return found;
      }
      return undefined;
    };
    await render(
      <ThemeProvider override="dark">
        <PrayerLog prayers={day} onChange={noop} />
      </ThemeProvider>
    );
    const upcoming = ring(screen.getByRole('button', { name: 'Isha: Upcoming' }));
    const open = ring(screen.getByRole('button', { name: 'Maghrib: Log when ready. Change' }));
    expect(open).toBe(colors.dark.lineStrong);
    expect(upcoming).not.toBe(colors.dark.line);
    expect(upcoming).not.toBe(open);
    expect(upcoming).toBe(withAlpha(colors.dark.lineStrong, 0.55));
  });

  it('shows Made up with the Prayed later look', async () => {
    await render(
      <ThemeProvider override="dark">
        <PrayerLog prayers={[{ name: 'Asr', time: '15:42', status: 'madeUp' }]} onChange={noop} />
      </ThemeProvider>
    );
    expect(screen.getByText('Made up')).toHaveStyle({ color: colors.dark.accentInk });
    expect(screen.getByRole('button', { name: 'Asr: Made up. Change' })).toBeOnTheScreen();
  });

  it('shows the parent’s statuses, even when they equal the ones before a tap', async () => {
    const onChange = jest.fn();
    const { rerender } = await render(<PrayerLog prayers={day} onChange={onChange} />);
    await userEvent.press(screen.getByRole('button', { name: 'Maghrib: Log when ready. Change' }));
    expect(onChange).toHaveBeenLastCalledWith(3, 'prayed');
    // The save failed and the cache is unchanged: the same statuses come back.
    await rerender(<PrayerLog prayers={day.map((p) => ({ ...p }))} onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Maghrib: Log when ready. Change' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Maghrib: Prayed. Change' })).toBeNull();
    // The parent applies the tap, then reverts it.
    const tapped = day.map((p, i) => (i === 3 ? { ...p, status: 'prayed' as const } : p));
    await rerender(<PrayerLog prayers={tapped} onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Maghrib: Prayed. Change' })).toBeOnTheScreen();
    await rerender(<PrayerLog prayers={day} onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Maghrib: Log when ready. Change' })).toBeOnTheScreen();
  });

  it('renders an empty list', async () => {
    await render(<PrayerLog prayers={[]} />);
    expect(screen.getByLabelText('Salah today')).toHaveProp('accessibilityRole', 'list');
    expect(screen.queryByRole('button')).toBeNull();
  });
});
