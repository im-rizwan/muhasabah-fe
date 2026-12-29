import 'react-native-gesture-handler/jestSetup';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { BackHandler, ScrollView, Share } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { ReactElement } from 'react';
import { queryClient } from '@/api/query-client';
import { trackingSummaryApi } from '@/api/tracking-summary';
import { worshipApi, type QuranKept } from '@/api/worship';
import { useToastStore } from '@/components/ui/Toast';
import { today } from '@/features/shared/dates';
import { keep } from '@/ledger/here';
import { outbox } from '@/sync';
import { useAuthStore } from '@/store/auth';
import { ARABIC } from '@/quran/data/arabic.generated';
import { ENGLISH } from '@/quran/data/english.generated';
import { QURAN_FONT } from '@/quran/font';
import { indexOf, SURAH_COUNT, VERSE_COUNT, versesIn } from '@/quran/places';
import { ThemeProvider } from '@/theme';
import { ARABIC_SIZES, readLooks, useLooks, WORD_SIZES } from '../looks';
import { layOut, pieces, see } from '../__testutils__/list';
import { placeWords, unit, unitCount, unitOf } from '../units';
import { BookmarksScreen } from '../ui/BookmarksScreen';
import { ChooseScreen, placesFor } from '../ui/ChooseScreen';
import { ReaderScreen } from '../ui/ReaderScreen';
import { SearchScreen } from '../ui/SearchScreen';
import { useVisit } from '../useReading';
import { Visit } from '../visit';
import { offerOf, useWaiting } from '../waiting';
import { SO_FAR_ROOM } from '../ui/ReadSoFar';
import { ReadingOffer } from '../ui/ReadingOffer';
import { verseOf, wordsOf } from '../routes';

const mockRouter = { push: jest.fn(), dismissTo: jest.fn() };
const mockBack = jest.fn();
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return { useRouter: () => mockRouter, router: { canGoBack: () => true, back: () => mockBack() }, useFocusEffect: (cb: () => void) => useEffect(cb, [cb]), usePathname: () => '/today' };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const settle = (ms = 30) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const Ready = ({ children }: { children: ReactElement }) => <SafeAreaProvider initialMetrics={METRICS}><ThemeProvider override="light"><QueryClientProvider client={queryClient}>{children}</QueryClientProvider></ThemeProvider></SafeAreaProvider>;
async function open(ui: ReactElement) {
  await render(<Ready>{ui}</Ready>);
  await settle();
}
const arabic = (surah: number, verse: number) => ARABIC[surah - 1]!.split('\n')[verse - 1]!;
const english = (surah: number, verse: number) => ENGLISH[surah - 1]!.split('\n')[verse - 1]!;

// Its garbage collection would keep jest from ending
afterEach(() => queryClient.clear());

let kept: QuranKept;
const written: [string, unknown][] = [];
beforeEach(() => {
  jest.clearAllMocks();
  queryClient.clear();
  kept = { places: [], marks: [], notes: [] };
  written.length = 0;
  jest.spyOn(worshipApi, 'quranKept').mockImplementation(async () => kept);
  jest.spyOn(worshipApi, 'saveQuranPlace').mockImplementation(async ({ surah, verse, date, id = 'p' }) => ({ id, surah, verse, date, changed: 1 }));
  jest.spyOn(trackingSummaryApi, 'day').mockRejectedValue(new Error('not here'));
  jest.spyOn(outbox, 'enqueue').mockImplementation(((d: { key: string }, v: unknown) => {
    written.push([d.key, v]);
    return { clientId: `c${written.length}`, entryId: 'e', method: 'PUT' };
  }) as never);
  useToastStore.setState({ current: null });
  useLooks.setState({ looks: readLooks(undefined) });
});

describe('what the list is made of', () => {
  it.each(['verses', 'pages'] as const)('%s: every verse once, in order, and a surah’s name at each beginning', (mode) => {
    let next = 0;
    let opens = 0;
    for (let at = 0; at < unitCount(mode); at++) {
      const u = unit(mode, at);
      expect(indexOf({ surah: u.surah, verse: u.from })).toBe(next);
      expect(u.to).toBeLessThanOrEqual(versesIn(u.surah));
      next = indexOf({ surah: u.surah, verse: u.to }) + 1;
      opens += u.opens ? 1 : 0;
      expect(unitOf(mode, next - 1)).toBe(at);
    }
    expect([next, opens]).toEqual([VERSE_COUNT, SURAH_COUNT]);
  });

  it('says where a verse is', () => expect(placeWords(indexOf({ surah: 67, verse: 13 }))).toBe('Page 563 · Juz 29'));
});

describe('reading', () => {
  it('opens a surah with its name, the bismillah, the credit, and each verse word for word in its own font', async () => {
    await open(<ReaderScreen at={{ surah: 67, verse: 1 }} visit={new Visit()} />);
    expect(screen.getByLabelText('Al-Mulk, Page 562 · Juz 29')).toBeTruthy();
    expect(screen.getByText('English translation, Noor International Center\nV1.1.2 · QuranEnc.com')).toBeTruthy();
    // The words of 1:1 and nothing of its number
    expect(screen.getByText(arabic(1, 1).split('\u00a0')[0]!)).toBeTruthy();
    const verse = screen.getByText(arabic(67, 1));
    expect(verse).toHaveStyle({ fontFamily: QURAN_FONT, writingDirection: 'rtl' });
    expect(screen.getByText(english(67, 1))).toBeTruthy();
  });

  it('opens at the verse asked for, and what comes before is added above it', async () => {
    await open(<ReaderScreen at={{ surah: 2, verse: 255 }} visit={new Visit()} />);
    expect(pieces('verses')[0]).toMatchObject({ surah: 2, from: 255 });
    expect(screen.getByLabelText('Al-Baqarah, Page 42 · Juz 3')).toBeTruthy();
    await layOut(600);
    // Three windows of verses above, and 2:255 is still the first in sight
    expect(pieces('verses')[0]).toMatchObject({ surah: 2, from: 243 });
    expect(screen.getByLabelText('Al-Baqarah, Page 42 · Juz 3')).toBeTruthy();
    expect(screen.getByTestId('verses').props.maintainVisibleContentPosition).toEqual({ minIndexForVisible: 0 });
  });

  it('waits with what comes before until the page has slid in, and moves the list itself if the phone didn’t', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype as unknown as { scrollTo: (to: object) => void }, 'scrollTo').mockImplementation(() => undefined);
    await open(<ReaderScreen at={{ surah: 2, verse: 255 }} visit={new Visit()} />);
    // Laid out, and the phone says nothing of where the list stands
    const lay = () => act(async () => {
      const all = screen.getAllByTestId(/^piece-/);
      for (const p of all) p.props.onLayout({ nativeEvent: { layout: { height: 200 } } });
      screen.getByTestId('verses').props.onLayout({ nativeEvent: { layout: { height: 600 } } });
      screen.getByTestId('verses').props.onContentSizeChange(390, all.length * 200 + screen.getByTestId('verses').props.contentContainerStyle.paddingBottom);
    });
    await lay();
    await lay();
    expect(pieces('verses')[0]).toMatchObject({ surah: 2, from: 255 });
    await settle(600);
    expect(pieces('verses')[0]).toMatchObject({ surah: 2, from: 243 });
    await lay();
    await settle(300);
    expect(scrollTo).toHaveBeenCalledWith({ y: 12 * 200, animated: false });
    scrollTo.mockRestore();
  });

  it('runs on into the next surah, and stops at the Quran’s beginning and end', async () => {
    await open(<ReaderScreen at={{ surah: 113, verse: 5 }} visit={new Visit()} />);
    const said = () => pieces('verses').map((u) => `${u.surah}:${u.from}`);
    const end = ['113:5', '114:1', '114:2', '114:3', '114:4', '114:5', '114:6'];
    expect(said()).toEqual(end);
    await layOut(600);
    expect(said().slice(-7)).toEqual(end);
    await screen.unmount();
    await open(<ReaderScreen at={{ surah: 1, verse: 1 }} visit={new Visit()} />);
    await layOut(600);
    expect(pieces('verses')[0]).toMatchObject({ at: 0 });
    // Al-Fatihah's first verse is the bismillah: it isn't there twice. The one that is there opens Al-Baqarah
    expect(pieces('verses').filter((u) => u.opens)).toHaveLength(2);
    expect(screen.getAllByText(arabic(1, 1).split('\u00a0')[0]!)).toHaveLength(1);
  });

  it('a verse that isn’t there opens the beginning', async () => {
    await open(<ReaderScreen at={{ surah: 67, verse: 99 }} visit={new Visit()} />);
    expect(screen.getByLabelText('Al-Fatihah, Page 1 · Juz 1')).toBeTruthy();
  });

  it('the bar follows what is in sight', async () => {
    await open(<ReaderScreen at={{ surah: 67, verse: 1 }} visit={new Visit()} />);
    await see({ surah: 68, verse: 1 });
    expect(screen.getByLabelText('Al-Qalam, Page 564 · Juz 29')).toBeTruthy();
  });

  it('counts the translator’s footnotes from 1 in each verse, and opens them word for word', async () => {
    await open(<ReaderScreen at={{ surah: 6, verse: 103 }} visit={new Visit()} />);
    await fireEvent.press(screen.getAllByLabelText('Footnote 2')[0]!);
    await settle();
    expect(screen.getByText(/^Perceptive of the most precise and unapparent matters/)).toBeTruthy();
    expect(screen.getByText('Al-An’am 6:103'.replace('’', "'") + ' · English translation, Noor International Center, V1.1.2 · QuranEnc.com')).toBeTruthy();
  });

  it('copies and shares a verse whole: both languages, its footnotes and where it is from', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
    await open(<ReaderScreen at={{ surah: 112, verse: 1 }} visit={new Visit()} />);
    await fireEvent.press(screen.getAllByLabelText('More for verse 1')[0]!);
    await settle();
    expect(screen.getByText('Al-Ikhlas, verse 1')).toBeTruthy();
    await fireEvent.press(screen.getByText('Copy'));
    const copied = (Clipboard.setStringAsync as jest.Mock).mock.calls[0][0] as string;
    const [words, translated, note, from] = copied.split('\n\n');
    expect([words, translated]).toEqual([arabic(112, 1).split('\u00a0')[0], english(112, 1)]);
    expect(note).toMatch(/^\[2011\] Alone, without another/);
    expect(from).toBe('Al-Ikhlas 112:1\nEnglish translation, Noor International Center, V1.1.2 · QuranEnc.com');
    await settle(400);
    await fireEvent.press(screen.getAllByLabelText('More for verse 1')[0]!);
    await settle();
    await fireEvent.press(screen.getByText('Share'));
    expect(share).toHaveBeenCalledWith({ message: copied });
  });

  it('the Arabic alone runs on as a page does, and a press on a verse opens it', async () => {
    useLooks.setState({ looks: { arabic: 3, words: 2, translated: false } });
    await open(<ReaderScreen at={{ surah: 67, verse: 13 }} visit={new Visit()} />);
    // Page 563 begins with 67:13
    expect(pieces('pages')[0]).toMatchObject({ surah: 67, from: 13, to: 26, opens: false });
    expect(screen.queryByText(english(67, 13))).toBeNull();
    await fireEvent.press(screen.getByText(` ${arabic(67, 14)}`));
    await settle();
    expect(screen.getByText('Al-Mulk, verse 14')).toBeTruthy();
  });
});

/** Reads for so many seconds with these verses in sight. */
async function reads(seconds: number, surah: number, from: number, to: number) {
  await see({ surah, verse: from }, to - from + 1, METRICS.insets.bottom + SO_FAR_ROOM);
  await act(async () => jest.advanceTimersByTime(seconds * 1000));
}

describe('leaving', () => {
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    useWaiting.setState({ waiting: [], pace: null, open: [] });
    keep.state.setState({ standing: 'open' });
    let row: string | null = null;
    jest.spyOn(keep, 'beside').mockImplementation(async (_, change) => (row = change(row)));
  });
  afterEach(async () => {
    await screen.unmount();
    queryClient.clear();
    jest.useRealTimers();
    keep.state.setState({ standing: 'closed' });
  });
  function Route({ verse = 1 }: { verse?: number }) {
    return <ReaderScreen at={{ surah: 67, verse }} visit={useVisit()} />;
  }
  const start = async (verse = 1) => {
    await render(<Ready><Route verse={verse} /></Ready>);
    await act(async () => jest.advanceTimersByTimeAsync(50));
  };
  const back = async () => {
    await fireEvent.press(screen.getByLabelText('Back'));
    await act(async () => jest.advanceTimersByTimeAsync(1_000));
  };
  const away = async () => {
    await screen.unmount();
    await act(async () => jest.advanceTimersByTimeAsync(50));
  };

  it('after a look it just goes, and nothing on the page said otherwise', async () => {
    await start();
    await reads(4, 67, 1, 3);
    expect(screen.queryByText(/^Read /)).toBeNull();
    await back();
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Log it')).toBeNull();
  });

  it('marks what counts, asks exactly that, logs it, and the place goes on to the next verse', async () => {
    await start();
    for (let v = 1; v <= 13; v += 3) await reads(24, 67, v, v + 2);
    expect(screen.getByText('Read 1 to 15')).toBeTruthy();
    expect(screen.getByLabelText('Al-Mulk, verse 15, read')).toBeTruthy();
    expect(screen.getByLabelText('Al-Mulk, verse 16')).toBeTruthy();
    await back();
    expect(mockBack).not.toHaveBeenCalled();
    expect(screen.getByText('You read Al-Mulk 1 to 15')).toBeTruthy();
    expect(screen.getByText('15 verses, on pages 562 and 563.')).toBeTruthy();
    // On the page, and under "To verse", so the last one is known again
    expect(screen.getAllByText(new RegExp(`^${english(67, 15).slice(0, 20)}`), { includeHiddenElements: true })).toHaveLength(2);
    await fireEvent.press(screen.getByLabelText('To verse, one earlier'));
    expect(screen.getByText('You read Al-Mulk 1 to 14')).toBeTruthy();
    await fireEvent.press(screen.getByText('Memorising'));
    await fireEvent.press(screen.getByText('Log it'));
    await act(async () => jest.advanceTimersByTimeAsync(600));
    expect(written).toEqual([['worship.quran.log', expect.objectContaining({ surahNumber: 67, fromVerse: 1, toVerse: 14, versesCount: 14, quranActivityTypeId: 'MEMORIZATION', date: today() })]]);
    expect(worshipApi.saveQuranPlace).toHaveBeenLastCalledWith({ surah: 67, verse: 15, date: today(), id: 'p' });
    expect(mockBack).toHaveBeenCalledTimes(1);
    await away();
    expect(offerOf(useWaiting.getState())).toBeNull();
  });

  it('can be logged from the page itself, and reading on counts only what is new', async () => {
    await start();
    await reads(30, 67, 1, 3);
    await fireEvent.press(screen.getByText('Read 1 to 3'));
    await fireEvent.press(screen.getByText('Log it'));
    await act(async () => jest.advanceTimersByTimeAsync(600));
    expect(mockBack).not.toHaveBeenCalled();
    expect(screen.queryByText(/^Read /)).toBeNull();
    await reads(10, 67, 1, 3);
    expect(screen.queryByText(/^Read /)).toBeNull();
    await reads(30, 67, 3, 5);
    expect(screen.getByText('Read 4 to 5')).toBeTruthy();
    await back();
    await fireEvent.press(screen.getByText('Log it'));
    expect(written.map(([, v]) => v)).toEqual([expect.objectContaining({ fromVerse: 1, toVerse: 3 }), expect.objectContaining({ fromVerse: 4, toVerse: 5 })]);
    // Opened again and read once more, they were read once more
    await away();
    await start();
    await reads(30, 67, 1, 3);
    expect(screen.getByText('Read 1 to 3')).toBeTruthy();
  });

  it('two surahs in one visit are both offered, and one can be left out', async () => {
    const visit = new Visit();
    await render(<Ready><ReaderScreen key="a" at={{ surah: 67, verse: 1 }} visit={visit} /></Ready>);
    await act(async () => jest.advanceTimersByTimeAsync(50));
    await reads(30, 67, 1, 3);
    await screen.rerender(<Ready><ReaderScreen key="b" at={{ surah: 55, verse: 1 }} visit={visit} /></Ready>);
    await act(async () => jest.advanceTimersByTimeAsync(50));
    await reads(30, 55, 1, 3);
    expect(screen.getByText('Read 6 verses')).toBeTruthy();
    await back();
    expect(screen.getByText('You read 6 verses')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Leave out Ar-Rahman 1 to 3'));
    expect(screen.getByText('You read Al-Mulk 1 to 3')).toBeTruthy();
    await fireEvent.press(screen.getByText('Log it'));
    expect(written).toHaveLength(1);
  });

  it('“I read up to here” on a verse counts to there', async () => {
    await start();
    await reads(1, 67, 1, 3);
    await fireEvent.press(within(screen.getByTestId(`piece-${indexOf({ surah: 67, verse: 3 })}`)).getByLabelText('More for verse 3'));
    await act(async () => jest.advanceTimersByTimeAsync(600));
    await fireEvent.press(screen.getByText('I read up to here'));
    await act(async () => jest.advanceTimersByTimeAsync(600));
    expect(screen.getByText('Read 1 to 3')).toBeTruthy();
  });

  it('“Not now” logs nothing and goes, with Android’s own Back too, and it isn’t offered again', async () => {
    const press: Parameters<typeof BackHandler.addEventListener>[1][] = [];
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_e, f) => {
      press.push(f);
      return { remove: () => undefined };
    });
    await start();
    await reads(30, 67, 1, 3);
    await act(async () => void press[press.length - 1]!({} as never));
    expect(screen.getByText('You read Al-Mulk 1 to 3')).toBeTruthy();
    await fireEvent.press(screen.getByText('Not now'));
    await act(async () => jest.advanceTimersByTimeAsync(600));
    expect(written).toEqual([]);
    expect(mockBack).toHaveBeenCalledTimes(1);
    await away();
    expect(offerOf(useWaiting.getState())).toBeNull();
  });

  it('closed before anyone could read the question, that is no “no”', async () => {
    await start();
    await reads(30, 67, 1, 3);
    await fireEvent.press(screen.getByLabelText('Back'));
    await fireEvent.press(screen.getByLabelText('Close'));
    await act(async () => jest.advanceTimersByTimeAsync(600));
    expect(mockBack).toHaveBeenCalledTimes(1);
    await away();
    expect(offerOf(useWaiting.getState())).toMatchObject({ day: today(), runs: [{ from: indexOf({ surah: 67, verse: 1 }), to: indexOf({ surah: 67, verse: 3 }) }] });
  });

  it('Android’s Back on the question goes on leaving, however late it comes, and is no “no” either', async () => {
    await start();
    await reads(30, 67, 1, 3);
    await fireEvent.press(screen.getByLabelText('Back'));
    await act(async () => jest.advanceTimersByTimeAsync(5000));
    const sheet = screen.container.queryAll((n) => typeof n.props.onRequestClose === 'function')[0]!;
    await fireEvent(sheet, 'requestClose');
    await act(async () => jest.advanceTimersByTimeAsync(600));
    expect(mockBack).toHaveBeenCalledTimes(1);
    await away();
    expect(offerOf(useWaiting.getState())).toMatchObject({ runs: [{ from: indexOf({ surah: 67, verse: 1 }), to: indexOf({ surah: 67, verse: 3 }) }] });
  });

  it('nothing counts while a sheet lies over the page', async () => {
    await start();
    await fireEvent.press(screen.getByLabelText('How it looks'));
    await reads(60, 67, 1, 3);
    await fireEvent.press(screen.getByLabelText('Close'));
    await act(async () => jest.advanceTimersByTimeAsync(100));
    await back();
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it('left by a swipe or the browser, the next screen offers it until it is answered, and one press logs it', async () => {
    await start();
    await reads(30, 67, 1, 3);
    await away();
    await render(<Ready><ReadingOffer /></Ready>);
    await act(async () => jest.advanceTimersByTimeAsync(60_000));
    expect(screen.getByText('You read Al-Mulk 1 to 3')).toBeTruthy();
    await fireEvent.press(screen.getByText('Log it'));
    expect(written).toEqual([['worship.quran.log', expect.objectContaining({ fromVerse: 1, toVerse: 3, quranActivityTypeId: 'RECITATION' })]]);
    await act(async () => jest.advanceTimersByTimeAsync(10_000));
    expect(screen.queryByText(/^You read/)).toBeNull();
  });

  it('gone back into the reader that day, it is one reading that goes on', async () => {
    await start();
    await reads(30, 67, 1, 3);
    await away();
    await start(4);
    expect(screen.getByText('Read 1 to 3')).toBeTruthy();
    await reads(30, 67, 4, 6);
    await back();
    expect(screen.getByText('You read Al-Mulk 1 to 6')).toBeTruthy();
  });

  it('without an account nothing is looked at or offered', async () => {
    const visit = new Visit(false);
    await render(<Ready><ReaderScreen at={{ surah: 67, verse: 1 }} visit={visit} /></Ready>);
    await act(async () => jest.advanceTimersByTimeAsync(50));
    await reads(60, 67, 1, 3);
    expect(visit.reading.runs()).toEqual([]);
    expect(useWaiting.getState().waiting).toEqual([]);
  });
});

describe('keeping a verse', () => {
  it('bookmarks it, and shows that it is', async () => {
    kept.marks = [{ surah: 67, verse: 2, date: '2026-12-14', at: 1 }];
    await open(<ReaderScreen at={{ surah: 67, verse: 1 }} visit={new Visit()} />);
    expect(screen.getByLabelText('Al-Mulk, verse 2, bookmarked')).toBeTruthy();
    await fireEvent.press(screen.getAllByLabelText('More for verse 1')[0]!);
    await settle();
    await fireEvent.press(screen.getByText('Bookmark'));
    expect(written).toEqual([['worship.quran.mark', { surah: 67, verse: 1, on: true, date: today() }]]);
    expect(useToastStore.getState().current).toMatchObject({ message: 'Al-Mulk 67:1 bookmarked', action: 'Undo' });
    await settle(400);
    await fireEvent.press(screen.getByLabelText('More for verse 2'));
    await settle();
    await fireEvent.press(screen.getByText('Take the bookmark off'));
    expect(written[1]).toEqual(['worship.quran.mark', { surah: 67, verse: 2, on: false, date: today() }]);
  });

  it('takes a private note, with the verse above it, and stops one that is too long', async () => {
    await open(<ReaderScreen at={{ surah: 67, verse: 13 }} visit={new Visit()} />);
    await fireEvent.press(screen.getByLabelText('More for verse 13'));
    await settle();
    await fireEvent.press(screen.getByText('Write a private note'));
    await settle(600);
    expect(screen.getByText('Al-Mulk 67:13')).toBeTruthy();
    expect(screen.getByText('Only you can see this.')).toBeTruthy();
    expect(screen.getAllByText(arabic(67, 13))).toHaveLength(2);
    const field = screen.getByPlaceholderText('What it says to you today');
    await fireEvent.changeText(field, 'x'.repeat(2001));
    await fireEvent.press(screen.getByText('Save note'));
    expect(screen.getByText('A note can be up to 2,000 characters. This one is 2,001.')).toBeTruthy();
    expect(written).toEqual([]);
    await fireEvent.changeText(field, ' Before I speak today. ');
    await fireEvent.press(screen.getByText('Save note'));
    expect(written).toEqual([['worship.quran.note', { surah: 67, verse: 13, text: 'Before I speak today.', date: today() }]]);
  });

  it('a verse that fills the sheet by itself stands under the note', async () => {
    await open(<ReaderScreen at={{ surah: 2, verse: 282 }} visit={new Visit()} />);
    await fireEvent.press(screen.getByLabelText('More for verse 282'));
    await settle();
    await fireEvent.press(screen.getByText('Write a private note'));
    await settle(600);
    const all = JSON.stringify(screen.toJSON());
    expect(all.lastIndexOf(arabic(2, 282))).toBeGreaterThan(all.indexOf('What it says to you today'));
  });

  it('a note that is there opens to be read, changed or deleted, with an Undo', async () => {
    kept.notes = [{ surah: 67, verse: 13, date: '2026-12-14', at: 1, text: 'Before I speak.' }];
    await open(<ReaderScreen at={{ surah: 67, verse: 13 }} visit={new Visit()} />);
    await fireEvent.press(screen.getByLabelText('More for verse 13'));
    await settle();
    await fireEvent.press(screen.getByText('Read or change your note'));
    await settle(600);
    expect(screen.getByDisplayValue('Before I speak.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Delete this note'));
    expect(written).toEqual([['worship.quran.note', { surah: 67, verse: 13, text: '', date: today() }]]);
    useToastStore.getState().current!.onAction!();
    expect(written[1]).toEqual(['worship.quran.note', { surah: 67, verse: 13, text: 'Before I speak.', date: today() }]);
  });
});

describe('bookmarks', () => {
  it('a card for each verse, the notes with them, and where they were before', async () => {
    kept = {
      places: [{ id: 'a', surah: 67, verse: 16, date: '2026-12-14', changed: 3 }, { id: 'b', surah: 36, verse: 12, date: '2026-12-12', changed: 2 }],
      marks: [{ surah: 67, verse: 12, date: '2026-12-13', at: 1 }, { surah: 67, verse: 15, date: '2026-12-14', at: 2 }],
      notes: [{ surah: 67, verse: 15, date: '2026-12-14', at: 2, text: 'Walk to work tomorrow.' }, { surah: 2, verse: 286, date: '2025-11-02', at: 0, text: 'Read this again.' }],
    };
    await open(<BookmarksScreen />);
    const names = () => screen.getByTestId('kept').props.data.map((v: { surah: number; verse: number }) => `${v.surah}:${v.verse}`);
    expect(names()).toEqual(['67:15', '67:12', '2:286']);
    expect(screen.getByText('Your note, 2 November 2025')).toBeTruthy();
    expect(screen.getByText('Ya-Sin, verse 12')).toBeTruthy();
    // Where they are now is on the page they came from
    expect(screen.queryByText('Al-Mulk, verse 16')).toBeNull();
    await fireEvent.press(screen.getByText('Notes'));
    expect(names()).toEqual(['67:15', '2:286']);
    await fireEvent.press(screen.getAllByText('Bookmarks')[1]!);
    expect(names()).toEqual(['67:15', '67:12']);
    await fireEvent.press(screen.getByText('Al-Mulk 67:12'));
    expect(mockRouter.push).toHaveBeenCalledWith(expect.stringMatching(/^\/quran\/read#67:12\./));
  });
  it('says how to begin when there are none', async () => {
    await open(<BookmarksScreen />);
    expect(screen.getByText('No bookmarks yet')).toBeTruthy();
  });
});

it('an address says the verse or the words after its #, whatever stands there', () => {
  expect([verseOf('67:13.4'), verseOf('2:255'), verseOf('67:99.1'), verseOf('x'), verseOf(undefined)]).toEqual([{ surah: 67, verse: 13 }, { surah: 2, verse: 255 }, null, null, null]);
  expect([wordsOf('who%20created'), wordsOf('100%'), wordsOf(undefined)]).toEqual(['who created', '', '']);
});

describe('how it looks', () => {
  it('changes at once, and the reader begins again where it was', async () => {
    await open(<ReaderScreen at={{ surah: 67, verse: 13 }} visit={new Visit()} />);
    await fireEvent.press(screen.getByLabelText('How it looks'));
    await settle();
    await fireEvent.press(screen.getByLabelText('Arabic size, one larger'));
    expect(useLooks.getState().looks.arabic).toBe(4);
    await fireEvent.press(screen.getByRole('switch'));
    expect(useLooks.getState().looks.translated).toBe(false);
    await fireEvent.press(screen.getByLabelText('Close'));
    await settle(400);
    expect(pieces('pages')[0]).toMatchObject({ surah: 67, from: 13, to: 26 });
  });

  it('what was kept is read back, and anything odd in it is left out', () => {
    expect(readLooks('{"arabic":6,"words":1,"translated":false}')).toEqual({ arabic: 6, words: 1, translated: false });
    expect([readLooks('nonsense'), readLooks('{"arabic":7,"words":"x"}')]).toEqual([{ arabic: 3, words: 2, translated: true }, { arabic: 3, words: 2, translated: true }]);
    // Lines leave room for the marks above and below at every size
    for (const s of ARABIC_SIZES) expect(s.lineHeight / s.fontSize).toBeGreaterThanOrEqual(2);
    for (const s of WORD_SIZES) expect(s.lineHeight / s.fontSize).toBeGreaterThan(1.5);
  });
});

describe('choosing a place', () => {
  it('understands a verse, a name, a number and words', () => {
    const titles = (typed: string) => placesFor(typed).map((p) => p.title);
    expect(titles('2:255')).toEqual(['Al-Baqarah, verse 255']);
    expect(titles('mulk')).toEqual(['Al-Mulk', 'Search the verses for “mulk”']);
    expect(titles('29').slice(-2)).toEqual(['Juz 29', 'Page 29']);
    expect(titles('562')).toEqual(['Page 562']);
    expect(titles('refuge')).toEqual(['Search the verses for “refuge”']);
    // More verses than it has: the surah itself, and how many there are
    expect(placesFor('67:31')).toEqual([expect.objectContaining({ title: 'Al-Mulk', subtitle: 'It has 30 verses', to: { surah: 67, verse: 1 } })]);
    expect(titles('115:1')).toEqual(['Search the verses for “115:1”']);
  });

  it('opens the reader there', async () => {
    await open(<ChooseScreen />);
    await fireEvent.press(screen.getByLabelText('2, Al-Baqarah, The Cow · 286 verses'));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith(expect.stringMatching(/^\/quran\/read#2:1\./));
    await fireEvent.press(screen.getByText('Juz'));
    await settle();
    await fireEvent.press(screen.getByLabelText("Juz 4, Al-'Imran, verse 93 · Page 62"));
    expect(mockRouter.dismissTo).toHaveBeenLastCalledWith(expect.stringMatching(/^\/quran\/read#3:93\./));
    await fireEvent.changeText(screen.getByLabelText('A surah, a verse or any words'), 'refuge');
    await fireEvent.press(screen.getByText('Search the verses for “refuge”'));
    expect(mockRouter.push).toHaveBeenCalledWith('/quran/search#refuge');
    // Return comes before the list has caught up with the last letters
    await fireEvent(screen.getByLabelText('A surah, a verse or any words'), 'submitEditing', { nativeEvent: { text: '2:255' } });
    expect(mockRouter.dismissTo).toHaveBeenLastCalledWith(expect.stringMatching(/^\/quran\/read#2:255\./));
  });
});

describe('searching', () => {
  it('shows each verse whole, and opens it in the Quran', async () => {
    await open(<SearchScreen first="اللطيف الخبير" />);
    expect(screen.getByText('2 verses')).toBeTruthy();
    expect([screen.getByText(arabic(6, 103)), screen.getByText(arabic(67, 14)), screen.getByText('Page 141')]).toHaveLength(3);
    await fireEvent.press(screen.getByText('Al-Mulk 67:14'));
    expect(mockRouter.push).toHaveBeenCalledWith(expect.stringMatching(/^\/quran\/read#67:14\./));
    await fireEvent.changeText(screen.getByLabelText('Words to look for'), 'zzzz');
    await settle();
    expect(screen.getByText('No verse has “zzzz”. Try fewer words, or another spelling.')).toBeTruthy();
  });
});
