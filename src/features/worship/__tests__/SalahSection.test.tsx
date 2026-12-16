import 'react-native-gesture-handler/jestSetup';
import { fireEvent, screen } from '@testing-library/react-native';
import { worshipApi, type OtherPrayerType } from '@/api/worship';
import { useToastStore } from '@/components/ui/Toast';
import { outbox } from '@/sync';
import { markReachable, markUnreachable } from '@/sync/connection';
import { today } from '../dates';
import { SalahSection } from '../ui/SalahSection';
import { clearCache, page, renderSection } from '../__testutils__/render';

jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));

const statuses = [
  { id: 's1', name: 'PRAYED_ON_TIME', label: 'Prayed on time', sortOrder: 1 },
  { id: 's2', name: 'PRAYED_LATE', label: 'Prayed late', sortOrder: 2 },
  { id: 's3', name: 'QADA', label: 'Made up', sortOrder: 3 },
  { id: 's4', name: 'MISSED', label: 'Missed', sortOrder: 4 },
];
const types: OtherPrayerType[] = [
  { id: 'su', name: 'Sunnah', isDefault: true, requiresRakahCount: true },
  { id: 'wi', name: 'Witr', isDefault: true, requiresRakahCount: true },
  { id: 'du', name: 'Duha', isDefault: true, requiresRakahCount: true },
  { id: 'ta', name: 'Tahajjud', isDefault: true, requiresRakahCount: true },
  { id: 'is', name: 'Istikhara', isDefault: true, requiresRakahCount: false },
];
const t = today();

beforeEach(() => {
  jest.spyOn(worshipApi, 'prayerStatuses').mockResolvedValue(statuses);
  // Every prayer still ahead today would read "Upcoming"; all times in the past keeps them open
  jest.spyOn(worshipApi, 'prayerTimesToday').mockResolvedValue({ date: t, fajr: '00:01', zuhr: '00:02', asr: '00:03', maghrib: '00:04', isha: '00:05' });
  jest.spyOn(worshipApi, 'dailyPrayers').mockResolvedValue(page([]));
  jest.spyOn(worshipApi, 'otherPrayerTypes').mockResolvedValue(types);
  jest.spyOn(worshipApi, 'otherPrayers').mockResolvedValue(page([]));
});
afterEach(() => {
  clearCache();
  outbox.clear();
  markReachable();
  useToastStore.setState({ current: null });
  jest.restoreAllMocks();
});

it('logs a daily prayer from its circle, with Undo', async () => {
  await renderSection(<SalahSection />);
  const fajr = await screen.findByRole('button', { name: /^Fajr: .*Change$/ });
  await fireEvent.press(fajr);
  expect(outbox.entries[0]).toMatchObject({ method: 'POST', path: '/tracking/prayers/daily', body: { prayerName: 'FAJR', prayerStatusId: 's1', date: t } });
  expect(useToastStore.getState().current).toMatchObject({ message: 'Fajr logged as prayed', action: 'Undo' });
});

it('shows only "Log another prayer" with the defaults named when none are logged (OP-Empty)', async () => {
  await renderSection(<SalahSection />);
  expect(await screen.findByText('Sunnah, Witr, Duha, Tahajjud, or any prayer you add yourself.')).toBeTruthy();
  expect(screen.getByRole('button', { name: /Log another prayer/ })).toBeTruthy();
});

it('logs Witr with 3 rakahs (OP-Log, OP-Logged)', async () => {
  await renderSection(<SalahSection />);
  await fireEvent.press(await screen.findByRole('button', { name: /Log another prayer/ }));
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('togglebutton', { name: 'Witr' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Rakahs, one rakah more' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  expect(outbox.entries[0]).toMatchObject({ method: 'POST', path: '/tracking/prayers/other', body: { otherPrayerTypeId: 'wi', rakahs: 3, date: t } });
  expect(useToastStore.getState().current).toMatchObject({ message: 'Witr logged, 3 rakahs', action: 'Undo' });
  expect(await screen.findByText('3 rakahs')).toBeTruthy();
});

it('offers an optional count for a prayer not counted in rakahs (OP-Log-optional), and words the offline toast', async () => {
  await renderSection(<SalahSection />);
  await fireEvent.press(await screen.findByRole('button', { name: /Log another prayer/ }));
  await fireEvent.press(screen.getByRole('togglebutton', { name: 'Istikhara' }));
  expect(screen.getByText('Rakahs (optional)')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Add rakahs' })).toBeTruthy();
  markUnreachable();
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  expect(outbox.entries[0].body).toMatchObject({ otherPrayerTypeId: 'is', rakahs: undefined });
  expect(useToastStore.getState().current?.message).toBe('Istikhara logged · saved on this device, will sync');
});

it('edits and clears a logged prayer (OP-Edit)', async () => {
  jest.spyOn(worshipApi, 'otherPrayers').mockResolvedValue(page([{ id: 'op', otherPrayerTypeId: 'du', otherPrayerType: types[2], rakahs: 4, date: t }]));
  await renderSection(<SalahSection />);
  await fireEvent.press(await screen.findByRole('button', { name: /Duha/ }));
  await fireEvent.press(screen.getByRole('button', { name: 'Rakahs, one rakah fewer' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  expect(outbox.entries[0]).toMatchObject({ method: 'PUT', path: '/tracking/prayers/other/op', body: { otherPrayerTypeId: 'du', rakahs: 3, notes: null } });
  await fireEvent.press(await screen.findByRole('button', { name: /Duha/ }));
  await fireEvent.press(screen.getByRole('button', { name: 'Clear this log' }));
  expect(outbox.entries[1]).toMatchObject({ method: 'DELETE', path: '/tracking/prayers/other/op' });
  expect(useToastStore.getState().current).toMatchObject({ message: 'Duha cleared', action: 'Undo' });
});

it('adds a type of prayer and chooses it (OP-Add-type)', async () => {
  await renderSection(<SalahSection />);
  await fireEvent.press(await screen.findByRole('button', { name: /Log another prayer/ }));
  await fireEvent.press(screen.getByRole('togglebutton', { name: 'Add a type' }));
  expect(await screen.findByText('For a prayer you pray often that isn’t on the list.')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Name'), 'T');
  await fireEvent.press(screen.getByRole('button', { name: 'Add type' }));
  expect(screen.getByText('2 to 100 characters')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Tarawih');
  await fireEvent.press(screen.getByRole('button', { name: 'Add type' }));
  expect(outbox.entries[0]).toMatchObject({ method: 'POST', path: '/customization/other-prayer-types', body: { name: 'Tarawih', requiresRakahCount: true } });
  const chip = await screen.findByRole('togglebutton', { name: 'Tarawih' });
  expect(chip.props.accessibilityState).toMatchObject({ checked: true });
});
