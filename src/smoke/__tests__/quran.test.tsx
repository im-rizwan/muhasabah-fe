import { pieces } from '@/features/quran/__testutils__/list';
import '../__testutils__/mocks';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { outbox } from '@/sync';
import { openApp, press, setUp, tearDown, useSmokeClock } from '../__testutils__/app';

/** The ways through the Quran with the app's real router: what stands after the # of an address arrives, and is all that names a verse. */
beforeEach(useSmokeClock);
afterEach(async () => {
  await tearDown();
  jest.useRealTimers();
});
const button = (name: string | RegExp) => screen.findByRole('button', { name });
const verse = async (surah: number, from: number) => waitFor(() => expect(pieces('verses')[0]).toMatchObject({ surah, from }));

it('from Worship to the place, to another surah, to a verse found by its words, and back', async () => {
  await setUp({ server: 'typical' });
  await openApp('/worship?section=quran');
  await press(await button('Carry on reading'));
  await verse(67, 16);
  // Another place takes the reader there, and leaves no page behind it
  await press(await button(/^Al-Mulk, Page 563/));
  await act(async () => void fireEvent.changeText(await screen.findByLabelText('A surah, a verse or any words'), 'kahf'));
  await press(await button(/^18, Al-Kahf/));
  await verse(18, 1);
  await press(await button(/^Al-Kahf, Page 293/));
  await act(async () => void fireEvent.changeText(await screen.findByLabelText('A surah, a verse or any words'), 'conceal your speech'));
  await press(await button(/^Search the verses for/));
  await waitFor(() => expect(screen.getByLabelText('Words to look for').props.value).toBe('conceal your speech'));
  await press(await screen.findByText('Al-Mulk 67:13'));
  await verse(67, 13);
  await act(async () => router.back());
  await waitFor(() => expect(screen.getByLabelText('Words to look for')).toBeTruthy());
}, 30_000);

it('the Quran’s place on Today goes on from where they stopped', async () => {
  await setUp({ server: 'typical' });
  await openApp('/today');
  await press(await button('Read on, Al-Mulk, verse 16'));
  await verse(67, 16);
});

it('a bookmark opens its verse', async () => {
  await setUp({ server: 'typical' });
  await openApp('/quran/bookmarks');
  await press(await screen.findByText('Al-Mulk 67:15'));
  await verse(67, 15);
  expect(outbox.pendingCount).toBe(0);
});

it('without a verse in its address the reader goes on from the place', async () => {
  await setUp({ server: 'typical' });
  await openApp('/quran/read');
  await verse(67, 16);
});

it('and begins at the beginning for someone new', async () => {
  await setUp({ server: 'empty' });
  await openApp('/quran/read');
  await verse(1, 1);
});
