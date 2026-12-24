import 'react-native-gesture-handler/jestSetup';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { Share } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { ReactElement } from 'react';
import { ARABIC } from '@/quran/data/arabic.generated';
import { ENGLISH } from '@/quran/data/english.generated';
import { QURAN_FONT } from '@/quran/font';
import { indexOf, SURAH_COUNT, VERSE_COUNT, versesIn } from '@/quran/places';
import { ThemeProvider } from '@/theme';
import { ARABIC_SIZES, readLooks, useLooks, WORD_SIZES } from '../looks';
import { placeWords, unit, unitCount, unitOf } from '../units';
import { ChooseScreen, placesFor } from '../ui/ChooseScreen';
import { ReaderScreen } from '../ui/ReaderScreen';
import { SearchScreen } from '../ui/SearchScreen';

const mockRouter = { push: jest.fn(), dismissTo: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, router: { canGoBack: () => true, back: jest.fn() } }));
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const settle = (ms = 30) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
async function open(ui: ReactElement) {
  await render(<SafeAreaProvider initialMetrics={METRICS}><ThemeProvider override="light">{ui}</ThemeProvider></SafeAreaProvider>);
  await settle();
}
const arabic = (surah: number, verse: number) => ARABIC[surah - 1]!.split('\n')[verse - 1]!;
const english = (surah: number, verse: number) => ENGLISH[surah - 1]!.split('\n')[verse - 1]!;
const reach = (what: 'onStartReached' | 'onEndReached') => act(async () => screen.getByTestId('verses').props[what]({ distanceFromStart: 0, distanceFromEnd: 0 }));

beforeEach(() => {
  jest.clearAllMocks();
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
    await open(<ReaderScreen at={{ surah: 67, verse: 1 }} />);
    expect(screen.getByLabelText('Al-Mulk, Page 562 · Juz 29')).toBeTruthy();
    expect(screen.getByText('English translation, Noor International Center\nV1.1.2 · QuranEnc.com')).toBeTruthy();
    // The words of 1:1 and nothing of its number
    expect(screen.getByText(arabic(1, 1).split('\u00a0')[0]!)).toBeTruthy();
    const verse = screen.getByText(arabic(67, 1));
    expect(verse).toHaveStyle({ fontFamily: QURAN_FONT, writingDirection: 'rtl' });
    expect(screen.getByText(english(67, 1))).toBeTruthy();
  });

  it('opens at the verse asked for, and what comes before is added above it', async () => {
    await open(<ReaderScreen at={{ surah: 2, verse: 255 }} />);
    const first = () => screen.getByTestId('verses').props.data[0];
    expect(first()).toMatchObject({ surah: 2, from: 255 });
    expect(screen.getByLabelText('Al-Baqarah, Page 42 · Juz 3')).toBeTruthy();
    await reach('onStartReached');
    expect(first()).toMatchObject({ surah: 2, from: 243 });
    expect(screen.getByTestId('verses').props.maintainVisibleContentPosition).toEqual({ minIndexForVisible: 0 });
  });

  it('runs on into the next surah, and stops at the Quran’s beginning and end', async () => {
    await open(<ReaderScreen at={{ surah: 113, verse: 5 }} />);
    const data = () => screen.getByTestId('verses').props.data;
    expect(data().map((u: { surah: number; from: number }) => `${u.surah}:${u.from}`)).toEqual(['113:5', '114:1', '114:2', '114:3', '114:4', '114:5', '114:6']);
    await reach('onEndReached');
    expect(data()).toHaveLength(7);
    await screen.unmount();
    await open(<ReaderScreen at={{ surah: 1, verse: 1 }} />);
    await reach('onStartReached');
    expect(data()[0]).toMatchObject({ at: 0 });
    // Al-Fatihah's first verse is the bismillah: it isn't there twice
    expect(screen.queryByText(arabic(1, 1).split('\u00a0')[0]!)).toBeNull();
  });

  it('a verse that isn’t there opens the beginning', async () => {
    await open(<ReaderScreen at={{ surah: 67, verse: 99 }} />);
    expect(screen.getByLabelText('Al-Fatihah, Page 1 · Juz 1')).toBeTruthy();
  });

  it('the bar follows what is in sight', async () => {
    await open(<ReaderScreen at={{ surah: 67, verse: 1 }} />);
    const list = screen.getByTestId('verses');
    await act(async () => list.props.onViewableItemsChanged({ viewableItems: [{ item: unit('verses', indexOf({ surah: 68, verse: 1 })) }], changed: [] }));
    expect(screen.getByLabelText('Al-Qalam, Page 564 · Juz 29')).toBeTruthy();
  });

  it('counts the translator’s footnotes from 1 in each verse, and opens them word for word', async () => {
    await open(<ReaderScreen at={{ surah: 6, verse: 103 }} />);
    await fireEvent.press(screen.getAllByLabelText('Footnote 2')[0]!);
    await settle();
    expect(screen.getByText(/^Perceptive of the most precise and unapparent matters/)).toBeTruthy();
    expect(screen.getByText('Al-An’am 6:103'.replace('’', "'") + ' · English translation, Noor International Center, V1.1.2 · QuranEnc.com')).toBeTruthy();
  });

  it('copies and shares a verse whole: both languages, its footnotes and where it is from', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
    await open(<ReaderScreen at={{ surah: 112, verse: 1 }} />);
    await fireEvent.press(screen.getByLabelText('More for verse 1'));
    await settle();
    expect(screen.getByText('Al-Ikhlas, verse 1')).toBeTruthy();
    await fireEvent.press(screen.getByText('Copy'));
    const copied = (Clipboard.setStringAsync as jest.Mock).mock.calls[0][0] as string;
    const [words, translated, note, from] = copied.split('\n\n');
    expect([words, translated]).toEqual([arabic(112, 1).split('\u00a0')[0], english(112, 1)]);
    expect(note).toMatch(/^\[2011\] Alone, without another/);
    expect(from).toBe('Al-Ikhlas 112:1\nEnglish translation, Noor International Center, V1.1.2 · QuranEnc.com');
    await settle(400);
    await fireEvent.press(screen.getByLabelText('More for verse 1'));
    await settle();
    await fireEvent.press(screen.getByText('Share'));
    expect(share).toHaveBeenCalledWith({ message: copied });
  });

  it('the Arabic alone runs on as a page does, and a press on a verse opens it', async () => {
    useLooks.setState({ looks: { arabic: 3, words: 2, translated: false } });
    await open(<ReaderScreen at={{ surah: 67, verse: 13 }} />);
    // Page 563 begins with 67:13
    expect(screen.getByTestId('verses').props.data[0]).toMatchObject({ surah: 67, from: 13, to: 26, opens: false });
    expect(screen.queryByText(english(67, 13))).toBeNull();
    await fireEvent.press(screen.getByText(` ${arabic(67, 14)}`));
    await settle();
    expect(screen.getByText('Al-Mulk, verse 14')).toBeTruthy();
  });
});

describe('how it looks', () => {
  it('changes at once, and the reader begins again where it was', async () => {
    await open(<ReaderScreen at={{ surah: 67, verse: 13 }} />);
    await fireEvent.press(screen.getByLabelText('How it looks'));
    await settle();
    await fireEvent.press(screen.getByLabelText('Arabic size, one larger'));
    expect(useLooks.getState().looks.arabic).toBe(4);
    await fireEvent.press(screen.getByRole('switch'));
    expect(useLooks.getState().looks.translated).toBe(false);
    await fireEvent.press(screen.getByLabelText('Close'));
    await settle(400);
    expect(screen.getByTestId('verses').props.data[0]).toMatchObject({ surah: 67, from: 13, to: 26 });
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
    expect(mockRouter.dismissTo).toHaveBeenCalledWith({ pathname: '/quran/read', params: expect.objectContaining({ surah: '2', verse: '1' }) });
    await fireEvent.press(screen.getByText('Juz'));
    await settle();
    await fireEvent.press(screen.getByLabelText("Juz 4, Al-'Imran, verse 93 · Page 62"));
    expect(mockRouter.dismissTo).toHaveBeenLastCalledWith({ pathname: '/quran/read', params: expect.objectContaining({ surah: '3', verse: '93' }) });
    await fireEvent.changeText(screen.getByLabelText('A surah, a verse or any words'), 'refuge');
    await fireEvent.press(screen.getByText('Search the verses for “refuge”'));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/quran/search', params: { q: 'refuge' } });
  });
});

describe('searching', () => {
  it('shows each verse whole, and opens it in the Quran', async () => {
    await open(<SearchScreen first="اللطيف الخبير" />);
    expect(screen.getByText('2 verses')).toBeTruthy();
    expect([screen.getByText(arabic(6, 103)), screen.getByText(arabic(67, 14)), screen.getByText('Page 141')]).toHaveLength(3);
    await fireEvent.press(screen.getByText('Al-Mulk 67:14'));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/quran/read', params: expect.objectContaining({ surah: '67', verse: '14' }) });
    await fireEvent.changeText(screen.getByLabelText('Words to look for'), 'zzzz');
    await settle();
    expect(screen.getByText('No verse has “zzzz”. Try fewer words, or another spelling.')).toBeTruthy();
  });
});
