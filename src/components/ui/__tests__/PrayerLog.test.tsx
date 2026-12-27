import { useState } from 'react';
import { Pressable, Text } from 'react-native';
import { render, screen, userEvent } from '@testing-library/react-native';
import { colors, ThemeProvider } from '@/theme';
import { PrayerLog, type PrayerLogItem, type PrayerStatus } from '../PrayerLog';

jest.mock('@expo-google-fonts/amiri', () => ({ Amiri_400Regular: 1 }));
jest.mock('@expo-google-fonts/figtree', () => ({ Figtree_400Regular: 1, Figtree_500Medium: 1, Figtree_600SemiBold: 1 }));
jest.mock('@expo-google-fonts/newsreader', () => ({ Newsreader_400Regular: 1, Newsreader_400Regular_Italic: 1, Newsreader_500Medium: 1 }));
jest.mock('@/utils/haptics', () => ({ haptics: { light: jest.fn(), mark: jest.fn(), selection: jest.fn() } }));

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
        onMark={(i) => {
          const status: PrayerStatus = prayers[i]!.status === 'open' ? 'prayed' : prayers[i]!.status === 'missed' ? 'madeUp' : 'open';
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

describe('PrayerLog', () => {
  it('is a named list with a word for every state', async () => {
    await render(<PrayerLog prayers={day} />);
    expect(screen.getByLabelText('Salah today')).toHaveProp('accessibilityRole', 'list');
    for (const word of ['Prayed', 'Prayed later', 'Not prayed · make up when you can', 'Log when ready']) {
      expect(screen.getByText(word)).toBeOnTheScreen();
    }
    // An upcoming prayer says so with its dot and its time; the word is spoken
    expect(screen.queryByText('Upcoming')).toBeNull();
    expect(screen.getByLabelText('Isha: Upcoming')).toBeOnTheScreen();
    expect(screen.getByText('05:12')).toBeOnTheScreen();
  });

  it('takes a list label for past days', async () => {
    await render(<PrayerLog prayers={day} label="Salah on Saturday 12 December" />);
    expect(screen.getByLabelText('Salah on Saturday 12 December')).toHaveProp('accessibilityRole', 'list');
  });

  it('announces prayer, state and what a press does on each circle', async () => {
    await render(<PrayerLog prayers={day} onMark={noop} />);
    const fajr = screen.getByRole('checkbox', { name: 'Fajr: Prayed' });
    expect(fajr).toBeChecked();
    expect(fajr).toHaveProp('accessibilityHint', 'Clears this log');
    const asr = screen.getByRole('checkbox', { name: 'Asr: Not prayed, make up when you can' });
    expect(asr).not.toBeChecked();
    expect(asr).toHaveProp('accessibilityHint', 'Opens the choices, like Made up');
    expect(screen.getByRole('checkbox', { name: 'Maghrib: Log when ready' })).toHaveProp('accessibilityHint', 'Marks it prayed');
    expect(screen.getByRole('checkbox', { name: 'Isha: Upcoming' })).toBeDisabled();
  });

  it('shows the Arabic name as Arabic', async () => {
    await render(<PrayerLog prayers={day} />);
    const ar = screen.getByText('الفجر');
    expect(ar).toHaveProp('accessibilityLanguage', 'ar');
    expect(ar).toHaveStyle({ fontFamily: 'Amiri_400Regular', writingDirection: 'rtl' });
  });

  it('reports the row pressed and shows only what the parent passes', async () => {
    const onMark = jest.fn();
    await render(<PrayerLog prayers={day} onMark={onMark} />);
    await userEvent.press(screen.getByRole('checkbox', { name: 'Maghrib: Log when ready' }));
    expect(onMark).toHaveBeenLastCalledWith(3);
    // The parent hasn't taken the tap, so the circle still shows its status.
    expect(screen.getByRole('checkbox', { name: 'Maghrib: Log when ready' })).not.toBeChecked();
    await userEvent.press(screen.getByRole('checkbox', { name: 'Fajr: Prayed' }));
    expect(onMark).toHaveBeenLastCalledWith(0);
  });

  it('marks, and takes the mark back, as the parent applies each tap', async () => {
    const save = jest.fn();
    await render(<Screen save={save} />);
    await userEvent.press(screen.getByRole('checkbox', { name: 'Maghrib: Log when ready' }));
    await userEvent.press(screen.getByRole('checkbox', { name: 'Maghrib: Prayed' }));
    expect(screen.getByRole('checkbox', { name: 'Maghrib: Log when ready' })).toBeOnTheScreen();
    expect(save.mock.calls).toEqual([
      [3, 'prayed'],
      [3, 'open'],
    ]);
  });

  it('gives a light tap in the hand when it marks, and none when it clears', async () => {
    const { haptics } = jest.requireMock('@/utils/haptics') as { haptics: { mark: jest.Mock } };
    haptics.mark.mockClear();
    await render(<PrayerLog prayers={day} onMark={noop} />);
    await userEvent.press(screen.getByRole('checkbox', { name: 'Maghrib: Log when ready' }));
    expect(haptics.mark).toHaveBeenCalledTimes(1);
    await userEvent.press(screen.getByRole('checkbox', { name: 'Fajr: Prayed' }));
    expect(haptics.mark).toHaveBeenCalledTimes(1);
  });

  it('says a row’s own words in place of the status’s, and draws the one that is due apart', async () => {
    await render(<PrayerLog prayers={[{ name: 'Asr', time: '15:42', status: 'open', due: true, note: 'Now, until 18:04' }, day[3]!]} onMark={noop} />);
    expect(screen.getByText('Now, until 18:04')).toBeOnTheScreen();
    expect(screen.getByRole('checkbox', { name: 'Asr: Now, until 18:04' })).toBeOnTheScreen();
    expect(screen.getByTestId('mark-due', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByTestId('mark-open', { includeHiddenElements: true })).toBeOnTheScreen();
  });

  it('shows the old status again when the parent rolls back a failed save', async () => {
    await render(<Screen save={noop} />);
    await userEvent.press(screen.getByRole('checkbox', { name: 'Asr: Not prayed, make up when you can' }));
    expect(screen.getByRole('checkbox', { name: 'Asr: Made up' })).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('button', { name: 'Save failed' }));
    expect(screen.getByRole('checkbox', { name: 'Asr: Not prayed, make up when you can' })).toBeOnTheScreen();
  });

  it('is read-only without onMark: the state is spoken, with nothing to press', async () => {
    await render(<PrayerLog prayers={day} />);
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.getByLabelText('Fajr: Prayed')).toBeOnTheScreen();
  });

  it('never logs an upcoming prayer', async () => {
    const onMark = jest.fn();
    const onRowPress = jest.fn();
    await render(<PrayerLog prayers={day} onMark={onMark} onRowPress={onRowPress} />);
    await userEvent.press(screen.getByRole('checkbox', { name: 'Isha: Upcoming' }));
    await userEvent.press(screen.getByRole('button', { name: 'Isha, 19:30, Upcoming' }));
    expect(onMark).not.toHaveBeenCalled();
    expect(onRowPress).not.toHaveBeenCalled();
  });

  it('opens details from the row, separately from the circle', async () => {
    const onMark = jest.fn();
    const onRowPress = jest.fn();
    await render(<PrayerLog prayers={day} onMark={onMark} onRowPress={onRowPress} />);
    const row = screen.getByRole('button', { name: 'Dhuhr, 12:33, Prayed later' });
    expect(row).toHaveProp('accessibilityHint', 'Opens the details');
    await userEvent.press(row);
    expect(onRowPress).toHaveBeenCalledWith(1);
    expect(onMark).not.toHaveBeenCalled();
  });

  it('has no row button without onRowPress', async () => {
    await render(<PrayerLog prayers={day} onMark={noop} />);
    expect(screen.queryByRole('button', { name: 'Dhuhr, 12:33, Prayed later' })).toBeNull();
    expect(screen.getAllByRole('checkbox')).toHaveLength(5);
  });

  it('draws an upcoming prayer as a small dot, never as a circle to press', async () => {
    await render(<PrayerLog prayers={day} onMark={noop} />);
    expect(screen.getByTestId('mark-upcoming', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getAllByTestId(/^mark-/, { includeHiddenElements: true })).toHaveLength(5);
  });

  it('shows Made up with the Prayed later look', async () => {
    await render(
      <ThemeProvider override="dark">
        <PrayerLog prayers={[{ name: 'Asr', time: '15:42', status: 'madeUp' }]} onMark={noop} />
      </ThemeProvider>
    );
    expect(screen.getByText('Made up')).toHaveStyle({ color: colors.dark.accentInk });
    expect(screen.getByRole('checkbox', { name: 'Asr: Made up' })).toBeOnTheScreen();
  });

  it('renders an empty list', async () => {
    await render(<PrayerLog prayers={[]} />);
    expect(screen.getByLabelText('Salah today')).toHaveProp('accessibilityRole', 'list');
    expect(screen.queryByRole('button')).toBeNull();
  });
});
