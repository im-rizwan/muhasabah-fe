import { render, screen, userEvent } from '@testing-library/react-native';
import { colors, ThemeProvider } from '@/theme';
import { nextPrayerStatus, PrayerLog, type PrayerLogItem } from '../PrayerLog';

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
    await render(<PrayerLog prayers={day} />);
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

  it('cycles a circle on tap and reports each status', async () => {
    const onChange = jest.fn();
    await render(<PrayerLog prayers={day} onChange={onChange} />);
    await userEvent.press(screen.getByRole('button', { name: 'Maghrib: Log when ready. Change' }));
    expect(onChange).toHaveBeenLastCalledWith(3, 'prayed');
    await userEvent.press(screen.getByRole('button', { name: 'Maghrib: Prayed. Change' }));
    expect(onChange).toHaveBeenLastCalledWith(3, 'later');
    await userEvent.press(screen.getByRole('button', { name: 'Maghrib: Prayed later. Change' }));
    expect(onChange).toHaveBeenLastCalledWith(3, 'missed');
    await userEvent.press(screen.getByRole('button', { name: 'Maghrib: Not prayed, make up when you can. Change' }));
    expect(onChange).toHaveBeenLastCalledWith(3, 'prayed');
    expect(onChange).toHaveBeenCalledTimes(4);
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
    await render(<PrayerLog prayers={day} />);
    expect(screen.queryByRole('button', { name: 'Dhuhr, 12:33, Prayed later' })).toBeNull();
    expect(screen.getAllByRole('button')).toHaveLength(5);
  });

  it('shows Made up with the Prayed later look', async () => {
    await render(
      <ThemeProvider override="dark">
        <PrayerLog prayers={[{ name: 'Asr', time: '15:42', status: 'madeUp' }]} />
      </ThemeProvider>
    );
    expect(screen.getByText('Made up')).toHaveStyle({ color: colors.dark.accentInk });
    expect(screen.getByRole('button', { name: 'Asr: Made up. Change' })).toBeOnTheScreen();
  });

  it('follows new statuses from the parent', async () => {
    const { rerender } = await render(<PrayerLog prayers={day} />);
    await userEvent.press(screen.getByRole('button', { name: 'Maghrib: Log when ready. Change' }));
    expect(screen.getByRole('button', { name: 'Maghrib: Prayed. Change' })).toBeOnTheScreen();
    // The parent undoes the log
    await rerender(<PrayerLog prayers={day.map((p) => ({ ...p }))} />);
    expect(screen.getByRole('button', { name: 'Maghrib: Prayed. Change' })).toBeOnTheScreen();
    await rerender(<PrayerLog prayers={day.map((p, i) => (i === 3 ? { ...p, status: 'later' } : p))} />);
    expect(screen.getByRole('button', { name: 'Maghrib: Prayed later. Change' })).toBeOnTheScreen();
  });

  it('renders an empty list', async () => {
    await render(<PrayerLog prayers={[]} />);
    expect(screen.getByLabelText('Salah today')).toHaveProp('accessibilityRole', 'list');
    expect(screen.queryByRole('button')).toBeNull();
  });
});
