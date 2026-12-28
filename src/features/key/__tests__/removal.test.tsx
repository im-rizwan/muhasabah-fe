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

it('comes up at every start until it is answered; closed, Today and Recovery code lead back to it', async () => {
  const first = await start();
  expect(note).toBeNull();
  // Closing answers nothing
  await act(async () => fireEvent.press(screen.getByLabelText('Close')));
  expect(note).toMatchObject({ after: title, action: 'Choose' });
  expect(mockKeep.stop).not.toHaveBeenCalled();
  await first.unmount();

  const second = await start();
  await press('Erase them');
  expect(note).toMatchObject({ after: title });
  expect(mockKeep.stop).not.toHaveBeenCalled();
  // The page's own notice opens it again, and there it can be stopped
  await press('Choose');
  await press('Keep my entries');
  expect(mockKeep.stop).toHaveBeenCalledTimes(1);
  expect(note).toBeNull();
  await second.unmount();
});

it('signed out it comes up each time too', async () => {
  useAuthStore.setState({ status: 'signedOut', user: null });
  const first = await start();
  await press('Erase them');
  await first.unmount();
  await start();
  expect(screen.getByText('Erase them')).toBeTruthy();
});
