import 'react-native-gesture-handler/jestSetup';
import { rhythmApi } from '@/api/rhythm';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import { prayerTimesApi } from '@/api/prayer-times';
import { trackingPrayersApi } from '@/api/tracking-prayers';
import { worshipApi, type OtherPrayerType } from '@/api/worship';
import { useToastStore } from '@/components/ui/Toast';
import { fetchPrayerStatuses } from '@/features/shared/prayer-statuses';
import { CONFIG, dayLog, PLACES, signIn, STATUSES, TIMES } from '@/features/today/test-utils';
import { useAuthStore } from '@/store/auth';
import { outbox } from '@/sync';
import { markReachable, markUnreachable } from '@/sync/connection';
import * as dates from '@/features/shared/dates';
import { longDay, shiftDay, stripDays, today } from '@/features/shared/dates';
import { SalahSection } from '../ui/SalahSection';
import { clearCache, page, renderSection, wrap } from '../__testutils__/render';
import { LOAD_ERROR_COPY } from '@/features/shared/LoadError';

jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));

const types: OtherPrayerType[] = [
  { id: 'su', name: 'Sunnah', isDefault: true, requiresRakahCount: true },
  { id: 'wi', name: 'Witr', isDefault: true, requiresRakahCount: true },
  { id: 'du', name: 'Duha', isDefault: true, requiresRakahCount: true },
  { id: 'ta', name: 'Tahajjud', isDefault: true, requiresRakahCount: true },
  { id: 'is', name: 'Istikhara', isDefault: true, requiresRakahCount: false },
];
/** The mocked TextInput's focus(), shared by every input under Jest. */
const nativeFocus = jest.requireActual('@react-native/jest-preset/jest/MockNativeMethods').default.focus as jest.Mock;

const t = today();
const strip = stripDays(t, 7);
const yesterday = strip[5].value;

beforeEach(() => {
  jest.spyOn(rhythmApi, 'firstDay').mockResolvedValue({ date: null });
  signIn();
  jest.spyOn(trackingPrayersApi, 'statuses').mockResolvedValue(STATUSES);
  jest.spyOn(trackingPrayersApi, 'locations').mockResolvedValue(PLACES);
  jest.spyOn(trackingPrayersApi, 'daily').mockResolvedValue(page([]));
  jest.spyOn(prayerTimesApi, 'config').mockResolvedValue(CONFIG);
  // Every prayer still ahead today would read "Upcoming"; all times in the past keeps them open
  jest
    .spyOn(prayerTimesApi, 'today')
    .mockResolvedValue({ ...TIMES, date: t, fajr: '00:01', zuhr: '00:02', asr: '00:03', maghrib: '00:04', isha: '00:05', jumuah: null });
  jest.spyOn(worshipApi, 'otherPrayerTypes').mockResolvedValue(types);
  jest.spyOn(worshipApi, 'otherPrayers').mockResolvedValue(page([]));
});
afterEach(() => {
  clearCache();
  outbox.clear();
  markReachable();
  useToastStore.setState({ current: null });
  useAuthStore.setState({ user: null });
  jest.restoreAllMocks();
});

describe('which day', () => {
  const short = (day: string) => stripDays(day, 1)[0].label;
  const joined = (daysAgo: number) =>
    useAuthStore.setState({ user: { ...useAuthStore.getState().user!, createdAt: `${shiftDay(t, -daysAgo)}T12:00:00.000Z` } });
  const names = () => screen.getAllByRole('radio').map((r) => r.props.accessibilityLabel);

  it('has today and yesterday large, whatever came before them', async () => {
    await renderSection(<SalahSection />);
    await screen.findByRole('checkbox', { name: /^Fajr: / });
    expect(names()).toEqual([strip[5].label, strip[6].label]);
    expect(screen.getByRole('button', { name: 'Earlier days' }).props.accessibilityState).toMatchObject({ expanded: false });
  });

  it('on day one there is only today, and on day two nothing earlier to open', async () => {
    joined(0);
    const view = await renderSection(<SalahSection />);
    await screen.findByRole('checkbox', { name: /^Fajr: / });
    expect(names()).toEqual([strip[6].label]);
    await act(async () => joined(1));
    await view.rerender(wrap(<SalahSection />));
    expect(names()).toEqual([strip[5].label, strip[6].label]);
    expect(screen.queryByRole('button', { name: 'Earlier days' })).toBeNull();
  });

  it('opens the days before yesterday, and fills in one after the other', async () => {
    await renderSection(<SalahSection />);
    await act(async () => fireEvent.press(await screen.findByRole('button', { name: 'Earlier days' })));
    expect(names()).toEqual([strip[5].label, strip[6].label, ...stripDays(shiftDay(t, -2), 7).map((d) => d.label)]);
    for (const back of [4, 3, 2]) {
      const day = shiftDay(t, -back);
      await act(async () => fireEvent.press(screen.getByRole('radio', { name: short(day) })));
      expect(await screen.findByText(longDay(day))).toBeTruthy();
      await act(async () => fireEvent.press(await screen.findByRole('checkbox', { name: /^Fajr: / })));
      expect(outbox.entries.at(-1)).toMatchObject({ kind: 'today.prayers.log', body: { prayerName: 'FAJR', date: day } });
    }
  });

  it('goes back week by week to day one and not past it', async () => {
    joined(12);
    await renderSection(<SalahSection />);
    await act(async () => fireEvent.press(await screen.findByRole('button', { name: 'Earlier days' })));
    expect(screen.getByRole('button', { name: 'Later' })).toBeDisabled();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Earlier' })));
    // Days 12 to 9 back: the last four since the account was made
    expect(names()).toHaveLength(2 + 4);
    expect(names()).toContain(short(shiftDay(t, -12)));
    expect(screen.getByRole('button', { name: 'Earlier' })).toBeDisabled();
  });

  it('putting the earlier days away goes back to today', async () => {
    await renderSection(<SalahSection />);
    await act(async () => fireEvent.press(await screen.findByRole('button', { name: 'Earlier days' })));
    await act(async () => fireEvent.press(screen.getByRole('radio', { name: short(shiftDay(t, -3)) })));
    expect(await screen.findByText(longDay(shiftDay(t, -3)))).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Hide earlier days' })));
    expect(await screen.findByText(longDay(t))).toBeTruthy();
    expect(names()).toHaveLength(2);
  });
});

describe('the five prayers: Today’s SalahDay under the day strip', () => {
  it('logs a prayer from its circle with Today’s write, toast and Undo', async () => {
    await renderSection(<SalahSection />);
    const fajr = await screen.findByRole('checkbox', { name: /^Fajr: / });
    await act(async () => fireEvent.press(fajr));
    expect(outbox.entries[0]).toMatchObject({
      kind: 'today.prayers.log',
      method: 'POST',
      path: '/tracking/prayers/daily',
      body: { prayerName: 'FAJR', prayerStatusId: 's-on', date: t },
    });
    expect(useToastStore.getState().current).toMatchObject({ message: 'Fajr logged as prayed', action: 'Undo' });
    expect(await screen.findByRole('checkbox', { name: /^Fajr: Prayed/ })).toBeTruthy();
  });

  it('shows the chosen past day, opens its details sheet and clears its log (flows/04: like today)', async () => {
    jest.spyOn(trackingPrayersApi, 'daily').mockImplementation(async (date: string) =>
      page(date === yesterday ? [dayLog('ASR', 's-late', { id: 'srv-asr', date: `${yesterday}T00:00:00.000Z` })] : [])
    );
    await renderSection(<SalahSection />);
    await act(async () => fireEvent.press(await screen.findByRole('radio', { name: strip[5].label })));
    expect(await screen.findByText(longDay(yesterday))).toBeTruthy();
    const asr = await screen.findByRole('checkbox', { name: /^Asr: Prayed later/ });
    expect(asr).toBeTruthy();
    // The row opens the details sheet; Clear this log is a DELETE of that day's log
    await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Asr, / })));
    await act(async () => fireEvent.press(await screen.findByRole('button', { name: 'Clear this log' })));
    expect(outbox.entries.at(-1)).toMatchObject({ kind: 'today.prayers.clear', method: 'DELETE', path: '/tracking/prayers/daily/srv-asr' });
    expect(useToastStore.getState().current).toMatchObject({ message: 'Asr cleared', action: 'Undo' });
  });
});

describe('offline on a cold start (review-m3 note 1)', () => {
  it('says it couldn’t reach Muhasabah, and the prayers and other prayers still log', async () => {
    await fetchPrayerStatuses();
    markUnreachable();
    await renderSection(<SalahSection />);
    expect(await screen.findByText(LOAD_ERROR_COPY.offline)).toBeTruthy();
    expect(screen.queryByText('Loading')).toBeNull();
    // The circles log (blind: the day's logs aren't known)
    await waitFor(() => expect(screen.getByRole('checkbox', { name: /^Isha: / })).toBeTruthy(), { timeout: 4000 });
    await act(async () => fireEvent.press(screen.getByRole('checkbox', { name: /^Isha: / })));
    expect(outbox.entries.at(-1)).toMatchObject({ body: { prayerName: 'ISHA', date: t } });
    expect(outbox.entries.at(-1)!.vars).toMatchObject({ blind: true });
    // No defaults footer: the day's other prayers aren't known, so it mustn't read as "none"
    expect(screen.queryByText(/or any prayer you add yourself/)).toBeNull();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: /Log another prayer/ })));
    expect(screen.getByRole('togglebutton', { name: 'Add a type' })).toBeTruthy();
  }, 10_000);

  it('Try again loads the day once the connection is back', async () => {
    markUnreachable();
    await renderSection(<SalahSection />);
    expect(await screen.findByText(LOAD_ERROR_COPY.offline)).toBeTruthy();
    await act(async () => markReachable());
    await waitFor(() => expect(screen.queryByText(LOAD_ERROR_COPY.offline)).toBeNull());
    expect(await screen.findByText('Sunnah, Witr, Duha, Tahajjud, or any prayer you add yourself.')).toBeTruthy();
  });
});

it('a failed load of the other prayers shows the error, not "none logged" (review-m3 note 8)', async () => {
  jest.spyOn(worshipApi, 'otherPrayers').mockRejectedValue(new (jest.requireActual('@/api/errors').ApiError)(500, 'INTERNAL_ERROR', 'x'));
  await renderSection(<SalahSection />);
  expect(await screen.findByText(LOAD_ERROR_COPY.failed, {}, { timeout: 4000 })).toBeTruthy();
  expect(screen.queryByText(/or any prayer you add yourself/)).toBeNull();
  expect(screen.getByRole('button', { name: /Log another prayer/ })).toBeTruthy();
}, 10_000);

it('edits a log whose counted type has no rakahs with the default count, never null (review-m3 note 5)', async () => {
  jest.spyOn(worshipApi, 'otherPrayers').mockResolvedValue(page([{ id: 'op', otherPrayerTypeId: 'wi', otherPrayerType: types[1], rakahs: null, date: t }]));
  await renderSection(<SalahSection />);
  await act(async () => fireEvent.press(await screen.findByRole('button', { name: /Witr/ })));
  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Done' })));
  expect(outbox.entries[0]).toMatchObject({ method: 'PUT', path: '/tracking/prayers/other/op', body: { rakahs: 2 } });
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

it('offline, clearing a Witr log that was never sent keeps its Undo (review-w4 item 2)', async () => {
  await renderSection(<SalahSection />);
  markUnreachable();
  await fireEvent.press(await screen.findByRole('button', { name: /Log another prayer/ }));
  await fireEvent.press(screen.getByRole('togglebutton', { name: 'Witr' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  // OP-Offline: a log offline has the check and no Undo
  expect(useToastStore.getState().current).toMatchObject({ message: 'Witr logged · saved on this device, will sync', icon: 'check' });
  expect(useToastStore.getState().current?.action).toBeUndefined();
  expect(outbox.pendingCount).toBe(1);
  await fireEvent.press(await screen.findByRole('button', { name: /Witr/ }));
  await fireEvent.press(screen.getByRole('button', { name: 'Clear this log' }));
  // The clear cancels the create that never left the device: nothing is queued, and the toast keeps its Undo
  expect(outbox.pendingCount).toBe(0);
  const shown = useToastStore.getState().current;
  expect(shown).toMatchObject({ message: 'Witr cleared · saved on this device, will sync', action: 'Undo' });
  await act(async () => shown?.onAction?.());
  expect(outbox.entries[0]).toMatchObject({ method: 'POST', path: '/tracking/prayers/other', body: { otherPrayerTypeId: 'wi' } });
  expect(await screen.findByRole('button', { name: /Witr/ })).toBeTruthy();
});

it('keeps Save enabled with a note too long, but sends nothing (GR-Study-note-error)', async () => {
  await renderSection(<SalahSection />);
  await fireEvent.press(await screen.findByRole('button', { name: /Log another prayer/ }));
  await fireEvent.press(screen.getByRole('togglebutton', { name: 'Witr' }));
  await fireEvent.changeText(screen.getByLabelText('Note'), 'x'.repeat(501));
  expect(screen.getByText('Notes can be up to 500 characters. This one is 501.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Save' })).not.toBeDisabled();
  nativeFocus.mockClear();
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  expect(outbox.pendingCount).toBe(0);
  expect(nativeFocus).toHaveBeenCalled();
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

describe('a sheet left open across midnight (review-m3b note 1)', () => {
  const tomorrow = shiftDay(t, 1);
  /** Midnight passes while the app is open: useToday checks again when the app comes back to the foreground. */
  function captureForeground(): () => void {
    const listeners: ((state: AppStateStatus) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((type, listener) => {
      if (type === 'change') listeners.push(listener as (state: AppStateStatus) => void);
      return { remove: () => undefined };
    });
    return () => {
      jest.spyOn(dates, 'today').mockReturnValue(tomorrow);
      for (const listener of listeners) listener('active');
    };
  }

  it('logs the prayer to the day the details sheet opened on, then the strip moves to the new day', async () => {
    const midnight = captureForeground();
    await renderSection(<SalahSection />);
    expect(await screen.findByText(longDay(t))).toBeTruthy();
    await act(async () => fireEvent.press(await screen.findByRole('button', { name: /^Isha, / })));
    await act(async () => fireEvent.press(await screen.findByRole('radio', { name: /^Prayed$/ })));
    await act(async () => midnight());
    // Still the day it opened on, behind the sheet
    expect(screen.getByText(longDay(t))).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByText('Done')));
    expect(outbox.entries.at(-1)).toMatchObject({ method: 'POST', body: { prayerName: 'ISHA', date: t } });
    // Once the sheet has gone, the strip follows today again
    expect(await screen.findByText(longDay(tomorrow))).toBeTruthy();
  });

  it('logs another prayer to the day its sheet opened on', async () => {
    const midnight = captureForeground();
    await renderSection(<SalahSection />);
    await fireEvent.press(await screen.findByRole('button', { name: /Log another prayer/ }));
    await fireEvent.press(screen.getByRole('togglebutton', { name: 'Witr' }));
    await act(async () => midnight());
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(outbox.entries.at(-1)).toMatchObject({ method: 'POST', path: '/tracking/prayers/other', body: { otherPrayerTypeId: 'wi', date: t } });
    expect(await screen.findByText(longDay(tomorrow))).toBeTruthy();
  });
});

it('logs another prayer to today when Today asks for it, whatever day the strip was left on', async () => {
  const view = await renderSection(<SalahSection />);
  await fireEvent.press(await screen.findByRole('radio', { name: strip[5].label }));
  await view.rerender(wrap(<SalahSection startLogging />));
  await fireEvent.press(await screen.findByLabelText('Witr'));
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  expect(outbox.entries.at(-1)).toMatchObject({ method: 'POST', body: { otherPrayerTypeId: 'wi', date: t } });
});
