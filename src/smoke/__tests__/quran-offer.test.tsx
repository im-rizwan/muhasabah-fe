import '../__testutils__/mocks';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { DaySummary } from '@/api/tracking-summary';
import { useWaiting } from '@/features/quran/waiting';
import { keep } from '@/ledger/here';
import { indexOf } from '@/quran/places';
import { openApp, pathname, press, settle, tearDown, useSmokeClock } from '../__testutils__/app';
import { phone } from '../__testutils__/phone';

/** What was read and not answered about is offered on the real Today, and one press moves everything that counts it. */
jest.setTimeout(60_000);
let row: string | null = null;
beforeEach(() => {
  useSmokeClock();
  row = null;
  jest.spyOn(keep, 'beside').mockImplementation(async (_, change) => (row = change(row)));
});
afterEach(async () => {
  await tearDown();
  keep.state.setState({ standing: 'closed' });
  useWaiting.setState({ waiting: [], logged: [], pace: null, open: [] });
  jest.useRealTimers();
});
const at = (surah: number, verse: number) => indexOf({ surah, verse });
const DAY = '2026-12-14';
const left = (day: string, from: number, to: number) => JSON.stringify({ waiting: [{ id: 'v', day, runs: [{ from, to }] }], logged: [], pace: null });

const summary = (p: Awaited<ReturnType<typeof phone>>, date: string) => p.send<DaySummary>('GET', '/tracking/summary', undefined, { date });

async function today(json: string) {
  const p = await phone(new Date(2026, 11, 14, 14, 0));
  await p.habit({ name: 'Quran', kind: 'QURAN', unit: 'PAGES', target: 1 }, '2026-12-13');
  // Someone who was here this morning: after days away nothing is counted
  await p.send('POST', '/tracking/prayers/daily', { prayerName: 'FAJR', prayerStatusId: 'PRAYED_ON_TIME', date: DAY });
  row = json;
  keep.state.setState({ standing: 'open' });
  await openApp('/today');
  await settle(100);
  return p;
}

it('after the app was closed, Today offers it, and the habit and the day’s pill move at once', async () => {
  const p = await today(left(DAY, at(67, 1), at(67, 15)));
  expect(screen.getByText('You read Al-Mulk 1 to 15')).toBeTruthy();
  const box = screen.getByTestId('day-slide').children.at(-1) as Parameters<typeof fireEvent>[0];
  await act(async () => fireEvent(box, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 340, height: 132 } } }));
  const toDo = () => Number(/(\d+) left/.exec(screen.getByTestId('day-slide-bar').props.accessibilityValue.text)![1]);
  const before = toDo();
  await press(screen.getByRole('button', { name: 'Log it' }));
  await settle(100);
  expect(toDo()).toBe(before - 1);
  const day = await summary(p, DAY);
  expect(day.quran).toEqual([expect.objectContaining({ fromVerse: 1, toVerse: 15, versesCount: 15 })]);
  expect(JSON.parse(row!)).toMatchObject({ waiting: [], logged: [{ runs: [{ from: at(67, 1), to: at(67, 15) }] }] });
  expect(screen.queryByText('You read Al-Mulk 1 to 15')).toBeNull();
});

it('yesterday’s goes on yesterday, changed first', async () => {
  const p = await today(left('2026-12-13', at(67, 1), at(67, 15)));
  await press(screen.getByRole('button', { name: 'You read Al-Mulk 1 to 15 yesterday' }));
  await settle(200);
  await press(screen.getByLabelText('To verse, one earlier'));
  await press(screen.getAllByRole('button', { name: 'Log it' }).at(-1)!);
  await waitFor(async () => expect((await summary(p, '2026-12-13')).quran).toEqual([expect.objectContaining({ toVerse: 14 })]));
  expect((await summary(p, DAY)).quran).toEqual([]);
});

it('closed, it is gone for good, and it stands on no page where something else is at the foot', async () => {
  await today(left(DAY, at(67, 1), at(67, 15)));
  await act(async () => router.push('/settings'));
  await settle();
  expect([pathname(), screen.queryByText('You read Al-Mulk 1 to 15')]).toEqual(['/settings', null]);
  await act(async () => router.back());
  await settle();
  await press(screen.getByRole('button', { name: 'Don’t log it' }));
  await settle();
  expect(screen.queryByText('You read Al-Mulk 1 to 15')).toBeNull();
  expect(row).toBeNull();
});
