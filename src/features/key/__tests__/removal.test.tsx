import 'react-native-gesture-handler/jestSetup';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { create } from 'zustand';
import type { Waits } from '@/api/vault';
import { __resetClosedNotesForTests } from '@/features/shared/closed-notes';
import { renderScreen } from '@/features/today/test-utils';
import { useAuthStore } from '@/store/auth';
import { RemovalNotice, RemovalSheet, useRemovalNote } from '../RemovalSheet';

const mockState = create<{ standing: string; apart: null; mine: string | null }>(() => ({ standing: 'open', apart: null, mine: null }));
const mockKeep = { waits: jest.fn<Promise<Waits | null>, []>(), stop: jest.fn(async () => undefined), guard: async (): Promise<unknown> => mockKeep, remember: (name: string, value: unknown) => mockState.setState({ mine: JSON.stringify({ [name]: value }) }), get state() { return mockState; } };
jest.mock('@/ledger/here', () => ({ keep: new Proxy({}, { get: (_, name: string) => mockKeep[name as keyof typeof mockKeep] }), watchKeep: () => undefined, onRecords: () => () => undefined }));
jest.mock('@/api/client', () => ({ ...jest.requireActual('@/api/client'), answersHere: () => true }));
jest.mock('@/services/tokens', () => ({ ...jest.requireActual('@/services/tokens'), lastKeptStore: { get: async () => 'me' } }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('@expo-google-fonts/amiri', () => ({ Amiri_400Regular: 1 }));
jest.mock('@expo-google-fonts/figtree', () => ({ Figtree_400Regular: 1, Figtree_500Medium: 1, Figtree_600SemiBold: 1 }));
jest.mock('@expo-google-fonts/newsreader', () => ({ Newsreader_400Regular: 1, Newsreader_400Regular_Italic: 1, Newsreader_500Medium: 1 }));
jest.mock('@/utils/haptics', () => ({ haptics: { light: jest.fn(), selection: jest.fn(), success: jest.fn() } }));

const erased: Waits = { removalDue: '2027-01-06T10:00:00.000Z', emailChangeDue: null };
const title = 'Your entries will be erased on 6 January';
let note: ReturnType<typeof useRemovalNote> = null;
function Today() {
  note = useRemovalNote();
  return null;
}
const start = async () => {
  note = null;
  const view = await renderScreen(
    <>
      <Today />
      <RemovalNotice />
      <RemovalSheet />
    </>
  );
  await act(async () => undefined);
  return view;
};
const press = async (what: string) => act(async () => fireEvent.press(screen.getByText(what)));

beforeEach(() => {
  mockKeep.waits.mockResolvedValue(erased);
  mockKeep.stop.mockClear();
  useAuthStore.setState({ status: 'signedIn', user: { id: 'me' } as never });
});
afterEach(__resetClosedNotesForTests);

it('comes up once by itself; closed, Today and Recovery code lead back to it until it is stopped', async () => {
  const first = await start();
  expect(screen.getByText('It was me')).toBeTruthy();
  expect(note).toBeNull();
  await press('It was me');
  expect(note).toMatchObject({ after: title, action: 'Stop it' });
  await first.unmount();

  await start();
  expect(note).toMatchObject({ after: title });
  expect(screen.queryByText('It was me')).toBeNull();
  // The page's own notice opens it again, and there it can be stopped
  await press('Stop it');
  await act(async () => fireEvent.press(screen.getAllByText('Stop it').at(-1)!));
  expect(mockKeep.stop).toHaveBeenCalledTimes(1);
  expect(note).toBeNull();
});

it('another day is another thing: it comes up again', async () => {
  const first = await start();
  await press('It was me');
  await first.unmount();
  mockKeep.waits.mockResolvedValue({ ...erased, removalDue: '2027-02-10T10:00:00.000Z' });
  await start();
  expect(screen.getByText('Your entries will be erased on 10 February')).toBeTruthy();
});

it('signed out there is nowhere else to find it, so it comes up each time', async () => {
  useAuthStore.setState({ status: 'signedOut', user: null });
  const first = await start();
  await press('It was me');
  await first.unmount();
  await start();
  expect(screen.getByText('It was me')).toBeTruthy();
});
