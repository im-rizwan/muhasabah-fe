import 'react-native-gesture-handler/jestSetup';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { __serverAnswersForTests, http } from '@/api/client';
import { queryClient } from '@/api/query-client';
import { LIST_NAMES, listKeys, listsApi, type CustomItem, type ListName } from '@/api/lists';
import { useToastStore } from '@/components/ui/Toast';
import { clearCache, renderSection } from '@/features/growth/__testutils__/render';
import { outbox, setSyncOwnerResolver } from '@/sync';
import { markReachable, markUnreachable } from '@/sync/connection';
import { inLogsLine, nameProblem, shownCount, splitList, usedLine } from '../logic';
import { renameRefreshes } from '../mutations';
import { ListScreen } from '../ui/ListScreen';
import { YourListsScreen } from '../ui/YourListsScreen';

__serverAnswersForTests();

jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), back: jest.fn(), replace: jest.fn(), canGoBack: () => true, setParams: jest.fn() },
}));

const built = (id: string, name: string): CustomItem => ({ id, name, isDefault: true, archivedAt: null, usageCount: 0 });
const mine = (id: string, name: string, usageCount = 0, archivedAt: string | null = null): CustomItem => ({ id, name, isDefault: false, archivedAt, usageCount });

const dhikr: CustomItem[] = [
  built('d1', 'Subhanallah'),
  built('d2', 'Alhamdulillah'),
  mine('d3', 'La hawla wa la quwwata illa billah', 14),
  mine('d4', 'Ya Hayyu ya Qayyum'),
  mine('d5', 'Hasbunallah', 2, '2026-11-01T00:00:00.000Z'),
];

function serve(lists: Partial<Record<ListName, CustomItem[]>>) {
  jest.spyOn(listsApi, 'read').mockImplementation(async (list) => lists[list] ?? []);
}

afterEach(() => {
  clearCache();
  outbox.clear();
  markReachable();
  mockPush.mockReset();
  useToastStore.setState({ current: null });
  jest.restoreAllMocks();
});

describe('Choices when you log', () => {
  it('lists the ten lists with what each offers, and opens one', async () => {
    serve({ 'dhikr-types': dhikr, 'prayer-locations': [built('p1', 'Home'), mine('p2', 'Nani’s house', 3)] });
    await renderSection(<YourListsScreen />);
    expect(await screen.findByText('The choices you see when you log something. Add your own wording; built-in items stay as they are.')).toBeTruthy();
    // Archived ones aren't offered, so aren't counted
    expect(await within(screen.getByRole('button', { name: /^Dhikr/ })).findByText('4')).toBeTruthy();
    expect(within(screen.getByRole('button', { name: /^Places you pray/ })).getByText('2')).toBeTruthy();
    expect(screen.getByText('Fitrah practices')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: /^Dhikr/ }));
    expect(mockPush).toHaveBeenCalledWith('/settings/lists/dhikr-types');
  });
});

describe('A list', () => {
  it('shows built-in items locked, theirs with their use, and archived ones', async () => {
    serve({ 'dhikr-types': dhikr });
    await renderSection(<ListScreen list="dhikr-types" />);
    expect(await screen.findByText('Built in')).toBeTruthy();
    expect(screen.getByText('Built-in items can’t be renamed or removed.')).toBeTruthy();
    expect(screen.getByText('In 14 logs')).toBeTruthy();
    expect(screen.getByText('Not used yet')).toBeTruthy();
    expect(screen.getByText('Archived')).toBeTruthy();
    // Built-in rows can't be opened
    expect(screen.queryByRole('button', { name: /Subhanallah/ })).toBeNull();
  });

  it('adds one, catching a name already there', async () => {
    serve({ 'dhikr-types': dhikr });
    await renderSection(<ListScreen list="dhikr-types" />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Add a dhikr' }));
    await fireEvent.changeText(screen.getByLabelText('Name'), 'subhanallah');
    await fireEvent.press(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByText('That’s already in your list')).toBeTruthy();
    expect(outbox.entries).toHaveLength(0);
    await fireEvent.changeText(screen.getByLabelText('Name'), '  Astaghfirullah ');
    await fireEvent.press(screen.getByRole('button', { name: 'Add' }));
    expect(outbox.entries[0]).toMatchObject({ method: 'POST', path: '/customization/dhikr-types', body: { name: 'Astaghfirullah' } });
    expect(useToastStore.getState().current).toMatchObject({ message: '“Astaghfirullah” added', action: 'Undo' });
    expect(await screen.findByText('Astaghfirullah')).toBeTruthy();
  });

  it('offers back one they archived when its name is typed again', async () => {
    serve({ 'dhikr-types': dhikr });
    await renderSection(<ListScreen list="dhikr-types" />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Add a dhikr' }));
    await fireEvent.changeText(screen.getByLabelText('Name'), 'hasbunallah');
    await fireEvent.press(screen.getByRole('button', { name: 'Add' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Bring it back' }));
    expect(outbox.entries[0]).toMatchObject({ method: 'POST', path: '/customization/dhikr-types/d5/unarchive' });
    expect(useToastStore.getState().current).toMatchObject({ message: '“Hasbunallah” is back' });
  });

  it('removes one no log uses, with Undo adding it again', async () => {
    serve({ 'dhikr-types': dhikr });
    await renderSection(<ListScreen list="dhikr-types" />);
    // What a log screen holds: the choices, archived left out
    queryClient.setQueryData(listKeys.picker('dhikr-types'), dhikr.filter((i) => !i.archivedAt));
    await fireEvent.press(await screen.findByRole('button', { name: /Ya Hayyu ya Qayyum/ }));
    expect(screen.getByText('Not used in any log yet, so it can be removed.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Remove' }));
    expect(outbox.entries[0]).toMatchObject({ method: 'DELETE', path: '/customization/dhikr-types/d4' });
    // Gone from the log screens' choices too
    expect((queryClient.getQueryData<CustomItem[]>(listKeys.picker('dhikr-types')) ?? []).map((i) => i.id)).not.toContain('d4');
    const toast = useToastStore.getState().current!;
    expect(toast).toMatchObject({ message: 'Removed “Ya Hayyu ya Qayyum”', action: 'Undo' });
    toast.onAction!();
    expect(outbox.entries.at(-1)).toMatchObject({ method: 'POST', path: '/customization/dhikr-types', body: { name: 'Ya Hayyu ya Qayyum' } });
  });

  it('renames one in use and archives it, never removes it', async () => {
    serve({ 'dhikr-types': dhikr });
    await renderSection(<ListScreen list="dhikr-types" />);
    await fireEvent.press(await screen.findByRole('button', { name: /La hawla/ }));
    expect(screen.getByText('This one stays while it’s in your logs')).toBeTruthy();
    expect(screen.getByText(/It’s in 14 dhikr logs\. You can still rename it/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Name'), 'La hawla wa la quwwata illa billah al-aliyy al-azim');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(outbox.entries[0]).toMatchObject({ method: 'PUT', path: '/customization/dhikr-types/d3', body: { name: 'La hawla wa la quwwata illa billah al-aliyy al-azim' } });
    expect(useToastStore.getState().current).toMatchObject({ message: 'Changes saved', action: 'Undo' });

    await fireEvent.press(await screen.findByRole('button', { name: /al-aliyy/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Archive' }));
    expect(outbox.entries.at(-1)).toMatchObject({ method: 'POST', path: '/customization/dhikr-types/d3/archive' });
    expect(useToastStore.getState().current).toMatchObject({ action: 'Undo' });
  });

  it('offline, a rename and an archive keep their Undo; an add follows the logs (PROPOSED)', async () => {
    serve({ 'dhikr-types': dhikr });
    await renderSection(<ListScreen list="dhikr-types" />);
    markUnreachable();
    await fireEvent.press(await screen.findByRole('button', { name: /La hawla/ }));
    await fireEvent.changeText(screen.getByLabelText('Name'), 'La hawla wa la quwwata');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(useToastStore.getState().current).toMatchObject({ message: 'Changes saved · saved on this device, will sync', action: 'Undo' });
    await fireEvent.press(await screen.findByRole('button', { name: /La hawla wa la quwwata/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Archive' }));
    const toast = useToastStore.getState().current!;
    expect(toast).toMatchObject({ message: '“La hawla wa la quwwata” archived · saved on this device, will sync', action: 'Undo' });
    await act(async () => toast.onAction!());
    expect(outbox.entries.at(-1)).toMatchObject({ method: 'POST', path: '/customization/dhikr-types/d3/unarchive' });
  });

  it('brings back one from Archived', async () => {
    serve({ 'dhikr-types': dhikr });
    await renderSection(<ListScreen list="dhikr-types" />);
    await fireEvent.press(await screen.findByRole('button', { name: /Hasbunallah/ }));
    expect(screen.getByText(/You archived this one.*It’s in 2 dhikr logs\./)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Bring it back' }));
    expect(outbox.entries[0]).toMatchObject({ method: 'POST', path: '/customization/dhikr-types/d5/unarchive' });
  });

  it('asks how many rakahs for another prayer', async () => {
    serve({ 'other-prayer-types': [built('o1', 'Witr')] });
    await renderSection(<ListScreen list="other-prayer-types" />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Add a prayer' }));
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Salat al-Hajah');
    await fireEvent.press(screen.getByRole('switch', { name: /Ask how many rakahs/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Add' }));
    expect(outbox.entries[0]).toMatchObject({ body: { name: 'Salat al-Hajah', requiresRakahCount: false } });
  });

  it('says when nothing of theirs is there yet', async () => {
    serve({ 'fasting-types': [built('f1', 'Ramadan')] });
    await renderSection(<ListScreen list="fasting-types" />);
    expect(await screen.findByText('Nothing of yours yet. Add your own wording and it’s there to choose when you log.')).toBeTruthy();
  });
});

describe('a rename reaches the log screens (review m4b B2)', () => {
  it('refetches the logs that show the item once the rename is sent', async () => {
    jest.spyOn(http, 'request').mockResolvedValue({ data: { success: true, data: {} } } as never);
    setSyncOwnerResolver(() => 'user-1');
    outbox.attach('user-1');
    serve({ 'dhikr-types': dhikr });
    await renderSection(<ListScreen list="dhikr-types" />);
    // Worship › Dhikr's day, with the old name in its log, and a log screen of another list
    queryClient.setQueryData(['dhikr', 'day', '2026-12-18'], [{ id: 'l1', dhikrTypeId: 'd3', dhikrType: { id: 'd3', name: 'La hawla wa la quwwata illa billah' } }]);
    queryClient.setQueryData(['fasting', 'range', '2026-12-01', '2026-12-31'], []);
    await fireEvent.press(await screen.findByRole('button', { name: /La hawla/ }));
    await fireEvent.changeText(screen.getByLabelText('Name'), 'La hawla wa la quwwata illa billah al-aliyy al-azim');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    await act(async () => {
      for (let i = 0; i < 20; i += 1) await Promise.resolve();
    });
    await waitFor(() => expect(outbox.entries).toHaveLength(0));
    expect(queryClient.getQueryState(['dhikr', 'day', '2026-12-18'])?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(['fasting', 'range', '2026-12-01', '2026-12-31'])?.isInvalidated).toBe(false);
  });

  it('maps every list to the logs that name its items', () => {
    const logs = Object.fromEntries(LIST_NAMES.map((l) => [l, renameRefreshes(l)[1]]));
    expect(logs).toEqual({
      'prayer-locations': ['prayers'],
      'other-prayer-types': ['prayers'],
      'dhikr-types': ['dhikr'],
      'fasting-types': ['fasting'],
      'charity-types': ['charity'],
      'islamic-study-subjects': ['study'],
      'study-modes': ['study'],
      'fitness-activities': ['health'],
      'nutrition-foods': ['health'],
      'fitrah-practices': ['health'],
    });
    for (const l of LIST_NAMES) expect(renameRefreshes(l)).toEqual(expect.arrayContaining([listKeys.picker(l), ['tracking']]));
  });
});

describe('list logic', () => {
  it('splits, counts and words', () => {
    const s = splitList(dhikr);
    expect([s.builtIn.length, s.yours.length, s.archived.length]).toEqual([2, 2, 1]);
    expect(shownCount(dhikr)).toBe(4);
    expect(usedLine(1)).toBe('In 1 log');
    expect(usedLine(0)).toBe('Not used yet');
    expect(inLogsLine(1, 'fast')).toBe('It’s in 1 fast log.');
  });

  it('checks a name', () => {
    expect(nameProblem('a', dhikr)).toMatchObject({ kind: 'length' });
    expect(nameProblem('x'.repeat(101), dhikr)).toMatchObject({ kind: 'length' });
    expect(nameProblem(' ALHAMDULILLAH', dhikr)).toMatchObject({ kind: 'taken' });
    expect(nameProblem('hasbunallah', dhikr)).toMatchObject({ kind: 'archived', item: { id: 'd5' } });
    // Renaming one to its own name, or to an archived one's
    expect(nameProblem('Ya Hayyu ya Qayyum', dhikr, 'd4')).toBeNull();
    expect(nameProblem('Hasbunallah', dhikr, 'd4')).toMatchObject({ kind: 'taken' });
    expect(nameProblem('Astaghfirullah', dhikr)).toBeNull();
  });
});
