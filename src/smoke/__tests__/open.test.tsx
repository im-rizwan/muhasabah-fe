import { pieces } from '@/features/quran/__testutils__/list';
import '../__testutils__/mocks';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { queryClient } from '@/api/query-client';
import { quranKeys } from '@/api/worship';
import { useToastStore } from '@/components/ui/Toast';
import { SHORTCUTS } from '@/features/quick/shortcuts';
import { forgetReturnTo } from '@/features/web/return-to';
import { outbox } from '@/sync';
import { openApp, pathname, press, settle, setUp, tearDown, useSmokeClock } from '../__testutils__/app';
import { requests } from '../__testutils__/server';

/**
 * What opens without signing in: the Qibla, and the Quran to read. Nothing of a person's is behind it: no place,
 * bookmark or note is shown or kept, and the server isn't asked for anything.
 */
beforeEach(useSmokeClock);
afterEach(async () => {
  await tearDown();
  forgetReturnTo();
  jest.useRealTimers();
});
const button = (name: string | RegExp) => screen.findByRole('button', { name });
const verse = async (surah: number, from: number) => waitFor(() => expect(pieces('verses')[0]).toMatchObject({ surah, from }));
const back = () => press(screen.getAllByRole('button', { name: /^(Back|Close)$/ }).at(-1)!);

describe('from Sign in, with nobody signed in', () => {
  it('the Qibla is one tap away, and Close goes back', async () => {
    await setUp({ account: 'signedOut' });
    await openApp('/sign-in');
    await press(await button('Qibla'));
    expect(pathname()).toBe('/open/qibla');
    expect(await screen.findByText('Which way depends on where you are')).toBeTruthy();
    expect(screen.queryByText('Add your city')).toBeNull();
    await back();
    expect(pathname()).toBe('/sign-in');
    expect(requests).toEqual([]);
  });

  it('the Quran opens by a surah, a verse or words, and reads on', async () => {
    await setUp({ account: 'signedOut' });
    await openApp('/sign-in');
    await press(await button('Quran'));
    expect(pathname()).toBe('/open/quran');
    expect(await screen.findByText(/once you sign in/)).toBeTruthy();
    await act(async () => void fireEvent.changeText(await screen.findByLabelText('A surah, a verse or any words'), 'kahf'));
    await press(await button(/^18, Al-Kahf/));
    await verse(18, 1);
    expect(pathname()).toBe('/open/read');
    await press(await button(/^Al-Kahf, Page 293/));
    await waitFor(() => expect(pathname()).toBe('/open/quran'));
    await act(async () => void fireEvent.changeText(screen.getAllByLabelText('A surah, a verse or any words').at(-1)!, 'conceal your speech'));
    await press(await button(/^Search the verses for/));
    expect(pathname()).toBe('/open/search');
    await press(await screen.findByText('Al-Mulk 67:13'));
    await verse(67, 13);
    expect(pathname()).toBe('/open/read');
    expect(requests).toEqual([]);
  }, 30_000);

  it('a verse can be copied and shared, and nothing about it is kept', async () => {
    await setUp({ account: 'signedOut' });
    // Something still in memory from before is never shown here
    queryClient.setQueryData(quranKeys.kept, { places: [{ surah: 67, verse: 16, date: '2026-12-13', at: 1 }], marks: [{ surah: 67, verse: 13, date: '2026-12-13', at: 1 }], notes: [{ surah: 67, verse: 13, text: 'mine alone', date: '2026-12-13', at: 1 }] });
    await openApp('/open/read#67:13');
    await verse(67, 13);
    await press((await screen.findAllByRole('button', { name: /67:13|verse 13/i }))[0]!);
    expect(await screen.findByText('Copy')).toBeTruthy();
    expect(screen.queryByText(/bookmark/i)).toBeNull();
    expect(screen.queryByText(/note/i)).toBeNull();
    expect(screen.queryByText('mine alone')).toBeNull();
    // Read for a while, then left: it isn't asked about, and nothing waits to be sent
    await settle(1200);
    await back();
    await settle();
    expect(screen.queryByText(/^You read/)).toBeNull();
    expect(useToastStore.getState().current).toBeNull();
    expect(outbox.pendingCount).toBe(0);
    expect(requests).toEqual([]);
  }, 30_000);
});

describe('a long press on the app’s icon', () => {
  const shown = (to: string) => to.split('?')[0];

  it.each(Object.entries(SHORTCUTS))('%s opens its place in a closed app, once the session is checked', async (place, to) => {
    await setUp({ account: 'booting' });
    await openApp(`/open/${place}`);
    await waitFor(() => expect(pathname()).toBe(shown(to)));
  });

  it.each(Object.entries(SHORTCUTS))('%s opens its place in an app that is open', async (place, to) => {
    await setUp();
    await openApp(`/open/${place}`);
    await waitFor(() => expect(pathname()).toBe(shown(to)));
  });

  it('signed out it leads to Sign in, never past it', async () => {
    await setUp({ account: 'signedOut' });
    await openApp('/open/reading');
    await waitFor(() => expect(pathname()).toBe('/sign-in'));
  });

  it('a place it doesn’t know starts the app as usual', async () => {
    await setUp({ account: 'signedOut' });
    await openApp('/open/settings');
    await waitFor(() => expect(pathname()).toBe('/sign-in'));
  });

  it('Back from it leads to where they were', async () => {
    await setUp();
    await openApp('/today');
    await act(async () => router.navigate('/open/reading'));
    await waitFor(() => expect(pathname()).toBe('/quran/read'));
    await act(async () => router.back());
    await waitFor(() => expect(pathname()).toBe('/today'));
  });

  it('the Qibla opens without internet and waits for no session, and Close leads into the app', async () => {
    await setUp({ account: 'booting', server: 'offline' });
    await openApp('/open/qibla');
    // The device's own copy of the account says where they live
    expect(screen.getByText('From Pune, your saved city')).toBeTruthy();
    expect(pathname()).toBe('/open/qibla');
    await back();
    await waitFor(() => expect(pathname()).toBe('/today'));
  });
});
