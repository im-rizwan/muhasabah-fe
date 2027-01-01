import '@/features/shared/__testutils__/mid-month';
import 'react-native-gesture-handler/jestSetup';
import { rhythmApi } from '@/api/rhythm';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { worshipApi, type QuranLog, type Surah } from '@/api/worship';
import { useToastStore } from '@/components/ui/Toast';
import { outbox } from '@/sync';
import { markReachable, markUnreachable } from '@/sync/connection';
import * as dayOne from '@/features/shared/dayOne';
import { monthName, monthOf, shiftDay, shiftMonth, today } from '@/features/shared/dates';
import { __resetDeviceCopiesForTests, readAndKeep } from '../deviceCopy';
import { hijriFor, hijriMonthName } from '@/features/shared/hijri';
import { emptyQuranDraft, useQuranDraft } from '../quranDraft';
import { OLD_LOG_CLEAR_NOTE } from '@/features/shared/FormParts';
import { QuranSection } from '../ui/QuranSection';
import { QuranLogSheet } from '../ui/QuranSheets';
import { SurahChooser } from '../ui/SurahChooser';
import { clearCache, page, renderSection, wrap } from '../__testutils__/render';
import { LOAD_ERROR_COPY } from '@/features/shared/LoadError';

jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return { router: { push: jest.fn(), back: jest.fn() }, useFocusEffect: (cb: () => void) => useEffect(cb, [cb]) };
});

// Names and meanings stand in for /reference/surahs; Arabic is left out on purpose.
const surahs: Surah[] = [
  { number: 18, name: 'Al-Kahf', arabicName: '', meaning: 'The Cave', verseCount: 110, juzStart: 15, juzEnd: 16 },
  { number: 67, name: 'Al-Mulk', arabicName: '', meaning: 'The Sovereignty', verseCount: 30, juzStart: 29, juzEnd: 29 },
];
const activities = [
  { id: 'r', name: 'RECITATION', label: 'Recitation', sortOrder: 1 },
  { id: 'm', name: 'MEMORIZATION', label: 'Memorization', sortOrder: 2 },
];
const t = today();
const hijriMonth = hijriMonthName(hijriFor(t).month);

function serve(logs: QuranLog[]) {
  jest.spyOn(worshipApi, 'quranLogs').mockImplementation(async (p) => page(logs.filter((l) => l.date >= (p.startDate ?? '') && l.date <= (p.endDate ?? '9'))));
}

beforeEach(() => {
  jest.spyOn(rhythmApi, 'firstDay').mockResolvedValue({ date: null });
  jest.spyOn(worshipApi, 'quranKept').mockResolvedValue({ places: [], marks: [], notes: [] });
  jest.spyOn(worshipApi, 'surahs').mockResolvedValue(surahs);
  jest.spyOn(worshipApi, 'quranActivityTypes').mockResolvedValue(activities);
});
afterEach(() => {
  clearCache();
  outbox.clear();
  markReachable();
  useToastStore.setState({ current: null });
  useQuranDraft.setState({ parked: null, surahChanged: false });
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

it('shows the empty state with one action (QR-Empty)', async () => {
  serve([]);
  await renderSection(<QuranSection />);
  expect(await screen.findByText('Your time with the Quran gathers here')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Log by hand' })).toBeTruthy();
});

it('keeps older readings in reach: no empty state for someone who read six weeks ago (review-m3 note 3)', async () => {
  const old = shiftDay(t, -42);
  serve([{ id: 'o', surahNumber: 18, surahName: 'Al-Kahf', quranActivityTypeId: 'r', versesCount: 10, juzzNumber: null, date: old }]);
  await renderSection(<QuranSection />);
  expect(await screen.findByRole('button', { name: `Show ${monthName(shiftMonth(monthOf(t), -1))}` })).toBeTruthy();
  expect(screen.queryByText('Your time with the Quran gathers here')).toBeNull();
});

it('offline on a cold start: says so, and still logs with the surahs and activities kept on the device (review-m3 note 1)', async () => {
  serve([]);
  await readAndKeep('surahs', 'everyone', async () => surahs);
  await readAndKeep('quran-activity-types', 'everyone', async () => activities);
  markUnreachable();
  await renderSection(<QuranSection />);
  expect(await screen.findByText(LOAD_ERROR_COPY.offline)).toBeTruthy();
  expect(screen.queryByText('Loading')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Log by hand' }));
  expect(screen.getByRole('togglebutton', { name: 'Reading' }).props.accessibilityState).toMatchObject({ checked: true });
  expect(worshipApi.quranLogs).not.toHaveBeenCalled();
});

it('shows cumulative figures for the Hijri month and the readings by day (QR-Home)', async () => {
  serve([
    { id: 'a', surahNumber: 18, surahName: 'Al-Kahf', quranActivityTypeId: 'r', versesCount: 10, juzzNumber: null, date: t },
    { id: 'b', surahNumber: 67, surahName: 'Al-Mulk', quranActivityTypeId: 'm', versesCount: 30, juzzNumber: 29, date: t },
  ]);
  await renderSection(<QuranSection />);
  expect(await screen.findByText(`Verses this ${hijriMonth}`)).toBeTruthy();
  expect(screen.getByText('40')).toBeTruthy();
  expect(screen.getByText(`Surahs this ${hijriMonth}`)).toBeTruthy();
  expect(screen.getByText('This week')).toBeTruthy();
  expect(screen.getByText('Memorising · 30 verses · Juz 29')).toBeTruthy();
});

it('goes to Choose a surah with the form kept, and saves the reading with Undo (QR-Log, QR-Logged)', async () => {
  serve([]);
  const view = await renderSection(<QuranSection />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Log by hand' }));
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  await fireEvent.press(screen.getByLabelText('Surah'));
  // The sheet closes, then the chooser opens; the form waits on the device
  expect(useQuranDraft.getState().parked).toMatchObject({ activityId: 'r', verses: 10 });
  await waitFor(() => expect(router.push).toHaveBeenCalledWith('/quran/surah'));
  useQuranDraft.getState().chooseSurah(18);
  // Back from the chooser: the section takes the form again (a fresh mount stands in for regaining focus)
  await view.rerender(wrap(<QuranSection key="back" />));
  expect(await screen.findByText('18 · Al-Kahf')).toBeTruthy();
  expect(screen.getByText('15')).toBeTruthy(); // the juz suggested from the surah
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  expect(outbox.entries[0]).toMatchObject({
    method: 'POST',
    path: '/tracking/quran',
    body: { surahNumber: 18, quranActivityTypeId: 'r', versesCount: 10, juzzNumber: 15, date: t },
  });
  expect(useToastStore.getState().current).toMatchObject({ message: '10 verses of Al-Kahf logged', action: 'Undo' });
});

it('edits and clears a reading (QR-Edit)', async () => {
  serve([{ id: 'b', surahNumber: 67, surahName: 'Al-Mulk', quranActivityTypeId: 'm', versesCount: 30, juzzNumber: 29, date: t }]);
  await renderSection(<QuranSection />);
  await fireEvent.press(await screen.findByRole('button', { name: /Al-Mulk/ }));
  expect(screen.getByText('A reading, today')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Verses, one verse fewer' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
  expect(outbox.entries[0]).toMatchObject({ method: 'PUT', path: '/tracking/quran/b', body: expect.objectContaining({ versesCount: 29 }) });
  markUnreachable();
  await fireEvent.press(await screen.findByRole('button', { name: /Al-Mulk/ }));
  await fireEvent.press(screen.getByRole('button', { name: 'Clear this log' }));
  expect(outbox.entries[1]).toMatchObject({ method: 'DELETE', path: '/tracking/quran/b' });
});

it('begins with where they stopped, and the ways in (picture 02)', async () => {
  serve([]);
  jest.spyOn(worshipApi, 'quranKept').mockResolvedValue({ places: [{ id: 'a', surah: 67, verse: 16, date: t, changed: 2 }, { id: 'b', surah: 18, verse: 10, date: t, changed: 1 }], marks: [], notes: [] });
  await renderSection(<QuranSection />);
  expect(await screen.findByText('Al-Mulk, verse 16')).toBeTruthy();
  expect(screen.getByText('Page 563 · Juz 29')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Carry on reading' }));
  expect(router.push).toHaveBeenLastCalledWith(expect.stringMatching(/^\/quran\/read#67:16\./));
  for (const [name, href] of [['Surahs', '/quran/choose'], ['Bookmarks', '/quran/bookmarks'], ['Search', '/quran/search']] as const) {
    await fireEvent.press(screen.getByRole('button', { name }));
    expect(router.push).toHaveBeenLastCalledWith(href);
  }
});

it('for someone who hasn’t read here yet, it begins at the beginning', async () => {
  serve([]);
  await renderSection(<QuranSection />);
  // Pressable once the app knows where they were
  await fireEvent.press(await screen.findByRole('button', { name: 'Start reading', disabled: false }));
  expect(router.push).toHaveBeenLastCalledWith(expect.stringMatching(/^\/quran\/read#1:1\./));
});

it('a reading that knows its verses says them, and is changed from verse to verse', async () => {
  serve([{ id: 'x1', surahNumber: 67, surahName: 'Al-Mulk', quranActivityTypeId: 'r', versesCount: 15, fromVerse: 1, toVerse: 15, juzzNumber: 29, date: t, notes: null }]);
  const enqueue = jest.spyOn(outbox, 'enqueue');
  await renderSection(<QuranSection />);
  await fireEvent.press(await screen.findByText('Al-Mulk 1 to 15'));
  expect(await screen.findByLabelText('From verse, one later')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('From verse, one later'));
  await fireEvent.press(screen.getByLabelText('To verse, one later'));
  await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
  expect(enqueue).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ id: 'x1', fromVerse: 2, toVerse: 16, versesCount: 15, juzzNumber: 29 }));
});

it('searches the surahs by name or number (QR-Surah)', async () => {
  const onChoose = jest.fn();
  await renderSection(<SurahChooser current={18} onChoose={onChoose} onBack={jest.fn()} />);
  expect(await screen.findByText('The Cave · 110 verses · Juz\u00A015\u2060–\u206016')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Search'), '67');
  expect(screen.queryByText('Al-Kahf')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: /^67, Al-Mulk/ }));
  expect(onChoose).toHaveBeenCalledWith(surahs[1]);
  await fireEvent.changeText(screen.getByLabelText('Search'), 'zzz');
  expect(screen.getByText('No surah matches “zzz”. Try a name or a number from 1 to 114.')).toBeTruthy();
  expect(router.push).not.toHaveBeenCalled();
});

it('won’t save more verses than the surah has (QR-Log-error)', async () => {
  const noop = jest.fn();
  await renderSection(
    <QuranLogSheet
      visible
      draft={{ ...emptyQuranDraft(t), activityId: 'r', surahNumber: 67, verses: 40 }}
      onDraft={noop}
      activities={activities}
      surah={surahs[1]}
      onChooseSurah={noop}
      onChooseJuz={noop}
      onChooseDay={noop}
      onSave={noop}
      onClear={noop}
      onClose={noop}
    />
  );
  expect(screen.getByText('Al-Mulk has 30 verses')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
});

it('says it couldn’t reach Muhasabah when the surahs were never kept on the device and it is offline (review-m3b note 4)', async () => {
  __resetDeviceCopiesForTests();
  markUnreachable();
  await renderSection(<SurahChooser current={null} onChoose={jest.fn()} onBack={jest.fn()} />);
  expect(await screen.findByText(LOAD_ERROR_COPY.offline)).toBeTruthy();
  // Try again once the connection is back lists them
  markReachable();
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('The Cave · 110 verses · Juz\u00A015\u2060–\u206016')).toBeTruthy();
});

describe('a reading more than a year old (review-m3b note 2)', () => {
  // The lists reach back to the start of the oldest month, which is partly older than the API logs
  const tooOld = () => jest.spyOn(dayOne, 'canLogOn').mockReturnValue(false);

  it('edits it without sending its day, which the API would refuse', async () => {
    serve([{ id: 'b', surahNumber: 67, surahName: 'Al-Mulk', quranActivityTypeId: 'm', versesCount: 30, juzzNumber: 29, date: t }]);
    await renderSection(<QuranSection />);
    await fireEvent.press(await screen.findByRole('button', { name: /Al-Mulk/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Verses, one verse fewer' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    expect(outbox.entries[0]).toMatchObject({ method: 'PUT', path: '/tracking/quran/b' });
    expect(outbox.entries[0].body).not.toHaveProperty('date');
    // Undo of the edit keeps the day too
    useToastStore.getState().current?.onAction?.();
    expect(outbox.entries.at(-1)!.body).not.toHaveProperty('date');
  });

  it('says a clear is for good, and offers no Undo that would lose it', async () => {
    tooOld();
    serve([{ id: 'b', surahNumber: 67, surahName: 'Al-Mulk', quranActivityTypeId: 'm', versesCount: 30, juzzNumber: 29, date: t }]);
    await renderSection(<QuranSection />);
    await fireEvent.press(await screen.findByRole('button', { name: /Al-Mulk/ }));
    expect(screen.getByText(OLD_LOG_CLEAR_NOTE)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Clear this log' }));
    expect(outbox.entries[0]).toMatchObject({ method: 'DELETE', path: '/tracking/quran/b' });
    expect(useToastStore.getState().current).toMatchObject({ message: 'Al-Mulk cleared' });
    expect(useToastStore.getState().current?.action).toBeUndefined();
  });

  it('a reading within the year keeps its Undo and no note', async () => {
    serve([{ id: 'b', surahNumber: 67, surahName: 'Al-Mulk', quranActivityTypeId: 'm', versesCount: 30, juzzNumber: 29, date: t }]);
    await renderSection(<QuranSection />);
    await fireEvent.press(await screen.findByRole('button', { name: /Al-Mulk/ }));
    expect(screen.queryByText(OLD_LOG_CLEAR_NOTE)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Clear this log' }));
    expect(useToastStore.getState().current).toMatchObject({ message: 'Al-Mulk cleared', action: 'Undo' });
  });
});
