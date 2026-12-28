import '../__testutils__/mocks';
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { useToastStore } from '@/components/ui/Toast';
import type { RoutineCalendar, RoutineItem } from '@/api/routine';
import { eachDay } from '@/features/rhythm/dates';
import { spanOn } from '@/features/routine/credit';
import { openApp, press, settle, tearDown, useSmokeClock } from '../__testutils__/app';
import { phone } from '../__testutils__/phone';

/** Versions and excused days on the real screens, with the counting that is on the phone behind them, as people use them. */
jest.setTimeout(60_000);
beforeEach(useSmokeClock);
afterEach(async () => {
  await tearDown();
  jest.useRealTimers();
});
const button = (name: string | RegExp) => screen.findByRole('button', { name });
const lastButton = (name: string) => screen.getAllByRole('button', { name }).at(-1)!;
const said = () => (useToastStore.getState() as unknown as { current?: { message: string } }).current?.message;
type Phone = Awaited<ReturnType<typeof phone>>;
const calendar = (p: Phone) => p.send<RoutineCalendar>('GET', '/routine/calendar');
const sizes = async (p: Phone, id: string, from: string, to: string) => {
  const item = (await p.send<RoutineItem[]>('GET', '/routine/items')).find((i) => i.id === id)!;
  return eachDay(from, to).map((d) => (spanOn(item, d)?.excused ? 'x' : (spanOn(item, d)?.target ?? 'out'))).join(' ');
};
const FIVE = ['FAJR', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA'];
async function prayed(p: Phone, days: string[], names = FIVE) {
  const prayerStatusId = (await p.send<{ id: string; name: string }[]>('GET', '/reference/prayer-statuses')).find((s) => s.name === 'PRAYED_ON_TIME')!.id;
  for (const date of days) for (const prayerName of names) await p.send('POST', '/tracking/prayers/daily', { date, prayerName, prayerStatusId });
}
async function inRamadan(p: Phone, read: string, startDate = '2027-02-08', endDate = '2027-02-15') {
  const { versions } = await p.send<RoutineCalendar>('POST', '/routine/versions', { kind: 'RAMADAN', name: 'Ramadan' });
  const id = versions[0]!.id;
  await p.send('PUT', `/routine/versions/${id}/items/${read}`, { as: 'OWN', unit: 'PAGES', target: 20, from: '2027-02-08' });
  await p.send('POST', '/routine/switches', { versionId: id, startDate, endDate });
  return id;
}

it('one press makes a version and opens it, and a second turns it on', async () => {
  const p = await phone(new Date(2026, 11, 14, 14, 0));
  await p.habit({}, '2026-12-08');
  await openApp('/plan?section=routine');
  await press(await button(/^Add a version/));
  const travel = await button(/^Travel/);
  await act(async () => {
    fireEvent.press(travel);
    fireEvent.press(travel);
  });
  await settle(200);
  expect(screen.queryByText(/It isn’t here|isn’t in your routine/)).toBeNull();
  await press(await button('Turn it on'));
  await press(lastButton('Turn it on'));
  await settle(100);
  expect(said()).toBe('Travel is on. Your usual is back after 20 December');
  expect((await calendar(p)).versions).toHaveLength(1);
  expect((await calendar(p)).switches).toEqual([expect.objectContaining({ startDate: '2026-12-14', endDate: '2026-12-20' })]);
});

it('a size changed inside a version is there from tomorrow, and going back to the usual ends all of it', async () => {
  const p = await phone(new Date(2027, 1, 10, 14, 0));
  const read = await p.habit({}, '2027-02-08');
  const id = await inRamadan(p, read);
  await p.tick(read, '2027-02-10', 20);
  await openApp(`/plan/version/${id}`);
  await press(await button(/^Read, 20 pages/));
  await press(await screen.findByLabelText('10 pages'));
  await press(await button('Save changes'));
  await settle(150);
  expect(screen.getByText('On until 15 February')).toBeTruthy();
  expect(await sizes(p, read, '2027-02-08', '2027-02-16')).toBe('20 20 20 10 10 10 10 10 5');
  await press(await button(/^Go back to my usual now/));
  await settle(150);
  expect(said()).toBe('Your usual routine is back');
  expect(await sizes(p, read, '2027-02-08', '2027-02-16')).toBe('20 20 5 5 5 5 5 5 5');
});

it('Travel inside Ramadan says what comes back, and leaves Ramadan whole when it’s taken off', async () => {
  const p = await phone(new Date(2027, 1, 10, 14, 0));
  const read = await p.habit({}, '2027-02-08');
  await inRamadan(p, read, '2027-02-08', '2027-03-09');
  const travel = (await p.send<RoutineCalendar>('POST', '/routine/versions', { kind: 'TRAVEL', name: 'Travel' })).versions.find((v) => v.name === 'Travel')!.id;
  await openApp(`/plan/version/${travel}`);
  await press(await button('Turn it on'));
  expect(screen.getByText('The day after, Ramadan is back. You can end it sooner.')).toBeTruthy();
  await press(lastButton('Turn it on'));
  await settle(100);
  expect(said()).toBe('Travel is on. Ramadan is back after 16 February');
  expect(await sizes(p, read, '2027-02-08', '2027-02-18')).toBe('20 20 5 5 5 5 5 5 5 20 20');
  await press(await button(/^Go back to Ramadan now/));
  await settle(100);
  expect(said()).toBe('Ramadan is back');
  expect(await sizes(p, read, '2027-02-08', '2027-02-18')).toBe(Array(11).fill(20).join(' '));
});

it('a version removed takes what was only in it along, and leaves nothing behind as paused', async () => {
  const p = await phone(new Date(2027, 1, 10, 14, 0));
  const read = await p.habit({}, '2027-02-08');
  const id = await inRamadan(p, read);
  await p.habit({ name: 'Tarawih', unit: 'TIMES', target: 1, onlyIn: id }, '2027-02-08');
  await openApp(`/plan/version/${id}`);
  await press(await button('Remove this version'));
  await press(await button('Remove it'));
  await settle(200);
  expect(await screen.findByText('Read')).toBeTruthy();
  expect(screen.queryByText('Paused')).toBeNull();
  expect(screen.queryByText('Tarawih')).toBeNull();
  expect(await sizes(p, read, '2027-02-08', '2027-02-11')).toBe('20 20 5 5');
});

it('on excused days Rhythm and Today hold nothing against anyone', async () => {
  const p = await phone(new Date(2026, 11, 13, 14, 0), { sex: 'FEMALE', createdAt: '2026-12-01T09:00:00.000Z' });
  await p.habit({ name: 'The five prayers', kind: 'PRAYERS', unit: 'PRAYERS', prayers: FIVE }, '2026-12-01');
  await p.habit({}, '2026-12-01');
  await prayed(p, eachDay('2026-12-01', '2026-12-05'));
  await p.send('POST', '/routine/excused', { startDate: '2026-12-06' });
  await openApp('/today');
  await settle(200);
  expect(await screen.findByText('Excused days')).toBeTruthy();
  expect(screen.queryByText('Welcome back')).toBeNull();
  await openApp('/rhythm');
  await settle(200);
  expect(screen.queryByText(/Look after|Come back to|lighter/)).toBeNull();
});

it('excused days turned on by mistake are taken off alone, and Undo brings them back', async () => {
  const p = await phone(new Date(2027, 1, 8, 14, 0));
  const read = await p.habit({}, '2027-02-01');
  const { id } = await p.send<RoutineCalendar>('POST', '/routine/excused', { startDate: '2027-02-02' });
  await p.send('PUT', `/routine/excused/${id}`, { endDate: '2027-02-07' });
  await openApp('/plan/excused');
  const start = await button('Start today');
  await act(async () => {
    fireEvent.press(start);
    fireEvent.press(start);
  });
  await settle(200);
  expect(await sizes(p, read, '2027-02-01', '2027-02-08')).toBe('5 x x x x x x x');
  await press(await button(/^Remove these days/));
  await settle(200);
  expect(await sizes(p, read, '2027-02-01', '2027-02-08')).toBe('5 x x x x x x 5');
  await act(async () => (useToastStore.getState() as unknown as { current: { onAction: () => void } }).current.onAction());
  await settle(200);
  expect(await sizes(p, read, '2027-02-01', '2027-02-08')).toBe('5 x x x x x x x');
});

it('a habit of so many times a week is drawn as pieces that fill, on a day of an earlier week too', async () => {
  const p = await phone(new Date(2026, 11, 20, 14, 0));
  const gym = await p.habit({ name: 'Gym', unit: 'TIMES', target: 1, perWeek: 3 }, '2026-12-01');
  await p.tick(gym, '2026-12-08');
  await openApp('/rhythm/day/2026-12-09');
  expect(await screen.findByText('that week', { includeHiddenElements: true })).toBeTruthy();
  // Today is open under it, with a week of its own
  const hidden = { includeHiddenElements: true };
  const week = () => within(screen.getAllByTestId('week-pieces', hidden).find((w) => within(w).queryByText('that week', hidden))!);
  const pieces = () => [week().queryAllByTestId('week-piece-done', hidden).length, week().queryAllByTestId('week-piece-open', hidden).length];
  expect(pieces()).toEqual([1, 2]);
  // To a screen reader the row says it in words
  expect(await button(/^Gym, 1 of 3 that week/)).toBeTruthy();
  await press(await screen.findByRole('checkbox', { name: 'Gym: Not yet' }));
  await settle(200);
  expect(pieces()).toEqual([2, 1]);
  await press(await screen.findByRole('checkbox', { name: 'Gym: Done' }));
  await settle(200);
  expect(pieces()).toEqual([1, 2]);
});
