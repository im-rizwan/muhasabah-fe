import 'react-native-gesture-handler/jestSetup';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { http } from '@/api/client';
import { currentToast, renderScreen, resetScreenState } from '@/features/today/test-utils';
import type { Hadith } from '@/hadith/day';
import { createKeyValueStorage } from '@/services/kv-storage';
import { useHadithShown } from '../shown';
import { HadithToday } from '../ui/HadithToday';

jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  const files: Record<string, unknown> = {};
  return { ...actual, createKeyValueStorage: (id: string) => (files[id] ??= actual.memoryStorage()) };
});
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn().mockResolvedValue(true) }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('@expo-google-fonts/amiri', () => ({ Amiri_400Regular: 1 }));
jest.mock('@expo-google-fonts/figtree', () => ({ Figtree_400Regular: 1, Figtree_500Medium: 1, Figtree_600SemiBold: 1 }));
jest.mock('@expo-google-fonts/newsreader', () => ({ Newsreader_400Regular: 1, Newsreader_400Regular_Italic: 1, Newsreader_500Medium: 1 }));
jest.mock('@/utils/haptics', () => ({ haptics: { light: jest.fn(), selection: jest.fn(), success: jest.fn() } }));

// Placeholders only: the words come from the packed file
const HADITH: Hadith = { id: 7, arabic: 'ARABIC_FROM_THE_SOURCE', english: 'Translation from the source.', from: 'WHO_RECORDED_IT', grade: 'GRADE' };
const kept = () => createKeyValueStorage('hadith').getString('today');

beforeEach(() => {
  resetScreenState();
  useHadithShown.getState().show(true);
});
afterEach(() => jest.restoreAllMocks());

const open = async () => {
  await renderScreen(<HadithToday hadith={HADITH} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Translation from the source. WHO_RECORDED_IT · GRADE' }));
  await screen.findByText(HADITH.arabic);
};

it('shows the whole translation, never cut off, with who recorded it and its grading', async () => {
  await renderScreen(<HadithToday hadith={HADITH} />);
  expect(screen.getByText('Hadith of the day')).toBeOnTheScreen();
  expect(screen.getByText(HADITH.english)).not.toHaveProp('numberOfLines');
  expect(screen.getByText('WHO_RECORDED_IT · GRADE')).toBeOnTheScreen();
});

it('opens with its Arabic and its source, and asks nothing of the network', async () => {
  const asked = jest.spyOn(http, 'request');
  await open();
  expect(screen.getByText('WHO_RECORDED_IT · GRADE · HadeethEnc.com')).toBeOnTheScreen();
  expect(asked).not.toHaveBeenCalled();
});

it('copies all of it with where it is from', async () => {
  await open();
  await fireEvent.press(screen.getByRole('button', { name: /^Copy/ }));
  expect(Clipboard.setStringAsync).toHaveBeenCalledWith('ARABIC_FROM_THE_SOURCE\n\nTranslation from the source.\n\nWHO_RECORDED_IT · GRADE\nHadeethEnc.com, hadith 7');
});

it('goes from Today when hidden, on this device alone, and Undo brings it back', async () => {
  const asked = jest.spyOn(http, 'request');
  await open();
  await fireEvent.press(screen.getByRole('button', { name: 'Hide from Today' }));
  await waitFor(() => expect(useHadithShown.getState().shown).toBe(false));
  expect(kept()).toBe('off');
  expect(asked).not.toHaveBeenCalled();
  currentToast()!.onAction!();
  expect(useHadithShown.getState().shown).toBe(true);
  expect(kept()).toBe('on');
});
