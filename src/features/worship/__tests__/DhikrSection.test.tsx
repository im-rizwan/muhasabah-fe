import 'react-native-gesture-handler/jestSetup';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { worshipApi, type DhikrType } from '@/api/worship';
import { useToastStore } from '@/components/ui/Toast';
import { outbox } from '@/sync';
import { markReachable, markUnreachable } from '@/sync/connection';
import { memoryStorage } from '@/services/kv-storage';
import { useAuthStore } from '@/store/auth';
import type { User } from '@/api/types';
import { __setDhikrStorageForTests, readGoals, readUnsavedCount, writeUnsavedCount } from '../dhikr';
import { readAndKeep } from '../deviceCopy';
import { DhikrSection } from '../ui/DhikrSection';
import { clearCache, page, renderSection } from '../__testutils__/render';
import { LOAD_ERROR_COPY } from '@/features/shared/LoadError';

jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));

// The Arabic below stands in for the API's arabicText; the tests only check it is shown as given.
const types: DhikrType[] = [
  { id: 's', name: 'Subhanallah', isDefault: true, arabicText: 'ARABIC-S' },
  { id: 'i', name: 'Istighfar', isDefault: true, arabicText: 'ARABIC-I' },
  { id: 'o', name: 'Old one', isDefault: false, archivedAt: '2026-01-01' },
];

/** The counter for a dhikr; with `count`, checks the value a screen reader hears ("21 of 33"). */
function counter(name: string, count?: string) {
  const el = screen.getByRole('button', { name: `Count one more. ${name}` });
  if (count !== undefined) expect(el.props.accessibilityValue).toEqual({ text: count });
  return el;
}

beforeEach(() => {
  __setDhikrStorageForTests(memoryStorage());
  jest.spyOn(worshipApi, 'dhikrTypes').mockResolvedValue(types);
  jest.spyOn(worshipApi, 'dhikrLogs').mockResolvedValue(page([]));
});
afterEach(() => {
  clearCache();
  outbox.clear();
  markReachable();
  useToastStore.setState({ current: null } as never);
  useAuthStore.setState({ user: null });
  jest.restoreAllMocks();
});

it('counts on the circle and saves the count as a log, back to 0, with Undo', async () => {
  await renderSection(<DhikrSection />);
  expect(await screen.findByText('ARABIC-S', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByText('Old one')).toBeNull();
  // Nothing to save or start again until something is counted
  expect(screen.getByText(/Counting by hand or on a tasbih/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Save/ })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Start again' })).toBeNull();

  await fireEvent.press(screen.getByText('Istighfar'));
  const circle = counter('Istighfar', '0 of 33');
  for (let i = 0; i < 21; i += 1) await fireEvent.press(circle);
  expect(counter('Istighfar', '21 of 33')).toBeTruthy();
  expect(readUnsavedCount()).toEqual({ typeId: 'i', typeName: 'Istighfar', count: 21 });

  await fireEvent.press(screen.getByRole('button', { name: 'Save 21 Istighfar' }));
  expect(outbox.entries[0]).toMatchObject({ method: 'POST', path: '/tracking/dhikr', body: expect.objectContaining({ dhikrTypeId: 'i', count: 21 }) });
  expect(counter('Istighfar', '0 of 33')).toBeTruthy();
  expect(useToastStore.getState().current).toMatchObject({ message: '21 Istighfar logged', action: 'Undo' });
  // The day's list shows it straight away
  expect(await screen.findByText('21')).toBeTruthy();
});

it('loses no tap when several land before the circle is drawn again', async () => {
  await renderSection(<DhikrSection />);
  await screen.findByText('ARABIC-S', { includeHiddenElements: true });
  await fireEvent.press(counter('Subhanallah', '0 of 33'));
  // Together, as on a slow phone: each of them hears the circle as it was drawn after the first
  const circle = counter('Subhanallah', '1 of 33');
  await act(async () => {
    for (let i = 0; i < 3; i += 1) void fireEvent.press(circle);
  });
  expect(counter('Subhanallah', '4 of 33')).toBeTruthy();
});

it('says rounds in words and starts again without saving', async () => {
  await renderSection(<DhikrSection />);
  const circle = await screen.findByRole('button', { name: /Count one more/ });
  for (let i = 0; i < 34; i += 1) await fireEvent.press(circle);
  expect(screen.getByText('One round of 33', { includeHiddenElements: true })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Start again' }));
  expect(counter('Subhanallah', '0 of 33')).toBeTruthy();
  expect(outbox.pendingCount).toBe(0);
});

it('keeps a count left unsaved', async () => {
  __setDhikrStorageForTests(memoryStorage());
  const { writeUnsavedCount } = jest.requireActual('../dhikr');
  writeUnsavedCount({ typeId: 'i', count: 12 });
  await renderSection(<DhikrSection />);
  expect(await screen.findByRole('button', { name: 'Save 12 Istighfar' })).toBeTruthy();
});

it('types a number, refuses 0, and saves it for the day', async () => {
  await renderSection(<DhikrSection />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Type a number' }));
  markUnreachable();
  expect(screen.getByText('Subhanallah · today')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('How many'), '0');
  expect(screen.getByText('Count at least 1')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Save Subhanallah' })).toBeDisabled();
  await fireEvent.press(screen.getByText('1000'));
  await fireEvent.press(screen.getByRole('button', { name: 'Save 1,000 Subhanallah' }));
  expect(outbox.entries[0]).toMatchObject({ body: expect.objectContaining({ dhikrTypeId: 's', count: 1000 }) });
  expect(useToastStore.getState().current?.message).toBe('1,000 Subhanallah logged · saved on this device, will sync');
});

it('opens a logged count to change or clear it', async () => {
  const today = new Date();
  const day = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  jest.spyOn(worshipApi, 'dhikrLogs').mockResolvedValue(page([{ id: 'l1', dhikrTypeId: 'i', dhikrType: types[1], count: 100, date: `${day}T00:00:00.000Z` }]));
  await renderSection(<DhikrSection />);
  await fireEvent.press(await screen.findByRole('button', { name: /^Istighfar, 100/ }));
  expect(screen.getByText('Istighfar, today')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Clear this log' }));
  expect(outbox.entries[0]).toMatchObject({ method: 'DELETE', path: '/tracking/dhikr/l1' });
  expect(useToastStore.getState().current).toMatchObject({ message: 'Istighfar cleared', action: 'Undo' });
  await waitFor(() => expect(screen.queryByRole('button', { name: /^Istighfar, 100/ })).toBeNull());
});

it('adds a dhikr and chooses it', async () => {
  await renderSection(<DhikrSection />);
  await fireEvent.press(await screen.findByText('Add'));
  expect(screen.getByText('A phrase you return to often. It joins your list for counting.')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Name'), 'La hawla wa la quwwata illa billah');
  await fireEvent.press(screen.getByRole('button', { name: 'Add dhikr' }));
  expect(outbox.entries[0]).toMatchObject({ method: 'POST', path: '/customization/dhikr-types', body: { name: 'La hawla wa la quwwata illa billah' } });
  expect(await screen.findByRole('button', { name: /Count one more. La hawla/ })).toBeTruthy();
});

it('hears each round as it completes, and its count as the circle’s value (review-m3 note 11)', async () => {
  // jest's react-native mock makes this a jest.fn already, whose calls earlier tests left
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  announce.mockClear();
  await renderSection(<DhikrSection />);
  const circle = await screen.findByRole('button', { name: 'Count one more. Subhanallah' });
  for (let i = 0; i < 33; i += 1) await fireEvent.press(circle);
  expect(counter('Subhanallah', '33 of 33')).toBeTruthy();
  expect(announce).toHaveBeenCalledTimes(1);
  expect(announce).toHaveBeenLastCalledWith('One round of 33');
});

describe('the number it counts to', () => {
  it('gives the circle as many points as the number, and keeps what is counted', async () => {
    await renderSection(<DhikrSection />);
    const circle = await screen.findByRole('button', { name: /Count one more/ });
    for (let i = 0; i < 40; i += 1) await fireEvent.press(circle);
    expect(screen.getByText('One round of 33', { includeHiddenElements: true })).toBeTruthy();
    await fireEvent.press(screen.getByRole('togglebutton', { name: 'Count to 100' }));
    expect(counter('Subhanallah', '40 of 100')).toBeTruthy();
    expect(screen.getByText('of 100', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByRole('togglebutton', { name: 'Count to 100' }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.queryByTestId('dhikr-rounds', { includeHiddenElements: true })).toBeNull();
    await fireEvent.press(screen.getByRole('togglebutton', { name: 'Count to 1,000' }));
    expect(screen.getByTestId('dhikr-rounds', { includeHiddenElements: true })).toBeTruthy();
    expect(outbox.pendingCount).toBe(0);
  });

  it('takes any other number, and keeps each dhikr’s own', async () => {
    await renderSection(<DhikrSection />);
    await fireEvent.press(await screen.findByRole('togglebutton', { name: 'Count to another number' }));
    await fireEvent.changeText(screen.getByLabelText('Your number'), '0');
    expect(screen.getByText('Count at least 1')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Your number'), '313');
    await fireEvent.press(screen.getByRole('button', { name: 'Count to 313' }));
    expect(counter('Subhanallah', '0 of 313')).toBeTruthy();
    expect(screen.getByRole('togglebutton', { name: 'Count to 313. Opens to change it' }).props.accessibilityState).toMatchObject({ checked: true });
    await fireEvent.press(screen.getByText('Istighfar'));
    expect(counter('Istighfar', '0 of 33')).toBeTruthy();
    await fireEvent.press(screen.getByText('Subhanallah'));
    expect(counter('Subhanallah', '0 of 313')).toBeTruthy();
    expect(readGoals()).toEqual({ s: 313 });
    // Another account on this phone starts with its own
    useAuthStore.setState({ user: { id: 'u2' } as User });
    expect(readGoals()).toEqual({});
  });
});

describe('offline on a cold start (review-m3 note 1)', () => {
  it('says it couldn’t reach Muhasabah, and still counts and saves with the dhikr kept on the device', async () => {
    useAuthStore.setState({ user: { id: 'u1' } as User });
    await readAndKeep('dhikr-types', 'account', async () => types);
    writeUnsavedCount({ typeId: 'i', count: 5 });
    markUnreachable();
    await renderSection(<DhikrSection />);
    expect(await screen.findByText(LOAD_ERROR_COPY.offline)).toBeTruthy();
    expect(screen.queryByText('Loading')).toBeNull();
    const circle = counter('Istighfar', '5 of 33');
    await fireEvent.press(circle);
    await fireEvent.press(screen.getByRole('button', { name: 'Save 6 Istighfar' }));
    expect(outbox.entries[0]).toMatchObject({ method: 'POST', path: '/tracking/dhikr', body: expect.objectContaining({ dhikrTypeId: 'i', count: 6 }) });
    expect(useToastStore.getState().current?.message).toBe('6 Istighfar logged · saved on this device, will sync');
  });

  it('shows another account’s dhikr list and unsaved count to no one else (review-m3 note 4)', async () => {
    useAuthStore.setState({ user: { id: 'u1' } as User });
    await readAndKeep('dhikr-types', 'account', async () => types);
    writeUnsavedCount({ typeId: 'i', count: 47 });
    useAuthStore.setState({ user: { id: 'u2' } as User });
    expect(readUnsavedCount()).toEqual({ typeId: null, typeName: null, count: 0 });
    markUnreachable();
    await renderSection(<DhikrSection />);
    expect(await screen.findByText(LOAD_ERROR_COPY.offline)).toBeTruthy();
    expect(screen.queryByText('Istighfar')).toBeNull();
    // Their own dhikr can still be added and counted
    expect(screen.getByText('Add')).toBeTruthy();
    await act(async () => markReachable());
    expect(await screen.findByRole('button', { name: 'Count one more. Subhanallah' })).toBeTruthy();
  });
});

describe('a count kept on a dhikr added offline (review-m3b note 3)', () => {
  const salawat: DhikrType = { id: 'srv-sal', name: 'Salawat', isDefault: false };

  it('stays on that dhikr once it has its server id', async () => {
    // Kept before the name was stored with the count: the outbox's id map finds it
    writeUnsavedCount({ typeId: 'local-sal', count: 50 });
    jest.spyOn(outbox, 'serverIdOf').mockImplementation((id) => (id === 'local-sal' ? 'srv-sal' : id));
    jest.spyOn(worshipApi, 'dhikrTypes').mockResolvedValue([...types, salawat]);
    await renderSection(<DhikrSection />);
    expect(await screen.findByRole('button', { name: 'Save 50 Salawat' })).toBeTruthy();
    expect(readUnsavedCount()).toMatchObject({ typeId: 'srv-sal', typeName: 'Salawat', count: 50 });
  });

  it('finds it by name after a restart', async () => {
    writeUnsavedCount({ typeId: 'local-sal', typeName: 'Salawat', count: 50 });
    jest.spyOn(worshipApi, 'dhikrTypes').mockResolvedValue([...types, salawat]);
    await renderSection(<DhikrSection />);
    expect(await screen.findByRole('button', { name: 'Save 50 Salawat' })).toBeTruthy();
  });

  it('keeps it on that dhikr while its create is still on the device, and saves it there', async () => {
    useAuthStore.setState({ user: { id: 'u1' } as User });
    await readAndKeep('dhikr-types', 'account', async () => types);
    writeUnsavedCount({ typeId: 'local-sal', typeName: 'Salawat', count: 50 });
    markUnreachable();
    await renderSection(<DhikrSection />);
    expect(await screen.findByRole('button', { name: 'Save 50 Salawat' })).toBeTruthy();
    // Not moved to the first chip on the device either
    expect(readUnsavedCount()).toMatchObject({ typeId: 'local-sal', typeName: 'Salawat', count: 50 });
    await fireEvent.press(screen.getByRole('button', { name: 'Save 50 Salawat' }));
    expect(outbox.entries[0]).toMatchObject({ method: 'POST', path: '/tracking/dhikr', body: expect.objectContaining({ dhikrTypeId: 'local-sal', count: 50 }) });
  });
  it('moves a count to the first dhikr when its own was archived or deleted, so a save is not refused (review-off note 1)', async () => {
    // Kept on Salawat, which has its server id now but is no longer in the list
    writeUnsavedCount({ typeId: 'srv-sal', typeName: 'Salawat', count: 40 });
    await renderSection(<DhikrSection />);
    const save = await screen.findByRole('button', { name: 'Save 40 Subhanallah' });
    await fireEvent.press(save);
    expect(outbox.entries[0]).toMatchObject({ method: 'POST', path: '/tracking/dhikr', body: expect.objectContaining({ dhikrTypeId: 's', count: 40 }) });
  });
});
