import '../__testutils__/mocks';
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { useToastStore } from '@/components/ui/Toast';
import type { RoutineCalendar, RoutineItem } from '@/api/routine';
import { eachDay } from '@/features/rhythm/dates';
import { habitReminders } from '@/features/reminders/habits';
import { useReminderSettings } from '@/features/reminders/settings';
import { spanOn } from '@/features/routine/credit';
import { openApp, press, settle, tearDown, useSmokeClock } from '../__testutils__/app';
import { phone } from '../__testutils__/phone';

/** Routines beside the main one and excused days on the real screens, with the counting that is on the phone behind them, as people use them. */
jest.setTimeout(60_000);
beforeEach(useSmokeClock);
afterEach(async () => {
  await tearDown();
  jest.useRealTimers();
});
const button = (name: string | RegExp) => screen.findByRole('button', { name });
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
const on = async (p: Phone, name: string, endDate: string | null = null, startDate = '2027-02-08') => {
  const { versions } = await p.send<RoutineCalendar>('POST', '/routine/versions', { kind: 'OWN', name });
  const id = versions.find((v) => v.name === name)!.id;
  await p.send('POST', '/routine/switches', { versionId: id, startDate, endDate });
  return id;
};
const ONCE = { unit: 'TIMES', target: 1 };

it('another routine is made once, however often it is pressed, and the next one is on with it', async () => {
  const p = await phone(new Date(2026, 11, 14, 14, 0));
  await p.habit({}, '2026-12-08');
  for (const name of ['Skin care', 'Tahajjud']) {
    await openApp('/plan?section=routine');
    await press(await button(/^Make another routine/));
    await press(await screen.findByLabelText(name));
    const make = await button('Make it');
    await act(async () => {
      fireEvent.press(make);
      fireEvent.press(make);
    });
    await settle(200);
    expect(screen.queryByText(/It isn’t here|isn’t in your plan/)).toBeNull();
    expect(said()).toBe(`${name} is on, beside your main routine`);
  }
  expect((await calendar(p)).versions.map((v) => v.name)).toEqual(['Skin care', 'Tahajjud']);
  expect((await calendar(p)).switches).toEqual([1, 2].map(() => expect.objectContaining({ startDate: '2026-12-14', endDate: null })));
  await openApp('/plan?section=routine');
  expect(await button('Skin care, On · nothing in it yet')).toBeTruthy();
  expect(await button('Tahajjud, On · nothing in it yet')).toBeTruthy();
});

it('Today has the main routine first, and each of the others under its own name', async () => {
  const p = await phone(new Date(2027, 1, 10, 14, 0));
  await p.habit({ name: 'Walk' }, '2027-02-08');
  const [skin, night] = [await on(p, 'Skin care'), await on(p, 'Tahajjud', '2027-02-20')];
  await p.habit({ name: 'Cream', ...ONCE, onlyIn: skin }, '2027-02-08');
  await p.habit({ name: 'Two rakahs', ...ONCE, onlyIn: night, ibadah: true }, '2027-02-08');
  await openApp('/today');
  await settle(300);
  const tabs = within(await screen.findByTestId('day-tabs'));
  const rows = within(tabs.getByLabelText('Skin care'));
  expect(rows.getByText('Cream')).toBeTruthy();
  expect(within(tabs.getByLabelText('Your routine')).queryByText('Cream')).toBeNull();
  // Worship stands with the prayers, under the name of its routine too
  const ibadah = within(screen.getByTestId('other-ibadah'));
  expect(within(ibadah.getByLabelText('Tahajjud')).getByText('Two rakahs')).toBeTruthy();
  expect(ibadah.queryByText('Beyond the five')).toBeNull();
  await press(await screen.findByRole('checkbox', { name: 'Cream: Not yet' }));
  await settle(200);
  expect(tabs.getByRole('button', { name: 'Skin care, All done' })).toBeTruthy();
  await press(tabs.getByRole('button', { name: 'Skin care, All done' }));
  expect(tabs.queryByText('Cream')).toBeNull();
});

it('a habit that is in two of them shows once, and is changed in which it is from its sheet', async () => {
  const p = await phone(new Date(2027, 1, 10, 14, 0));
  await p.habit({ name: 'Walk' }, '2027-02-08');
  const [skin, night] = [await on(p, 'Skin care'), await on(p, 'Exams')];
  const water = await p.habit({ name: 'Water', ...ONCE, onlyIn: skin }, '2027-02-08');
  await openApp(`/plan/version/${skin}`);
  await press(await button(/^Water,/));
  await press(await screen.findByLabelText('Exams'));
  expect(screen.getByText('It’s asked while any of them is on, and shows once.')).toBeTruthy();
  await press(await button('Save changes'));
  await settle(200);
  expect(said()).toBe('“Water” is in Skin care and Exams');
  expect((await calendar(p)).versions.map((v) => v.items.map((i) => i.itemId))).toEqual([[water], [water]]);
  expect(await button(/^Water, .*Also in Exams/)).toBeTruthy();
  await openApp('/today');
  await settle(300);
  expect(screen.getAllByRole('checkbox', { name: 'Water: Not yet' })).toHaveLength(1);
  // Out of one of them, it stays in the other
  await openApp(`/plan/version/${skin}`);
  await press(await button(/^Water,/));
  await press(await button('Take it out of Skin care'));
  await settle(200);
  expect((await calendar(p)).versions.map((v) => v.items.length)).toEqual([0, 1]);
  await act(async () => (useToastStore.getState() as unknown as { current: { onAction: () => void } }).current.onAction());
  await settle(200);
  expect((await calendar(p)).versions.map((v) => v.items.length)).toEqual([1, 1]);
  // And to the main one
  await openApp(`/plan/version/${night}`);
  await press(await button(/^Water,/));
  await press(await screen.findByLabelText('Main routine'));
  await press(await button('Save changes'));
  await settle(200);
  expect(said()).toBe('“Water” is in your main routine');
  await p.send('PUT', `/routine/switches/${(await calendar(p)).switches[0]!.id}`, { endDate: '2027-02-09' });
  await p.send('PUT', `/routine/switches/${(await calendar(p)).switches.find((s) => s.endDate === null)!.id}`, { endDate: '2027-02-09' });
  expect(await sizes(p, water, '2027-02-08', '2027-02-12')).toBe('1 1 1 1 1');
});

it('a reminder and another routine are saved together, and one Undo takes both back', async () => {
  const p = await phone(new Date(2027, 1, 10, 14, 0));
  const [skin, exams] = [await on(p, 'Skin care'), await on(p, 'Exams')];
  const id = await p.habit({ name: 'Water', ...ONCE, onlyIn: skin }, '2027-02-08');
  const reminder = () => habitReminders(useReminderSettings.getState().settings.habits)[id] ?? null;
  const homes = async () => (await calendar(p)).versions.filter((v) => v.items.some((i) => i.itemId === id && i.plan)).map((v) => v.id);
  await openApp(`/plan/version/${skin}`);
  await press(await button(/^Water, /));
  await press(await screen.findByLabelText('No reminder'));
  await press(await screen.findByLabelText('Exams'));
  await press(await button('Save changes'));
  await settle(300);
  expect(await homes()).toEqual([skin, exams]);
  expect(reminder()).toMatchObject({ way: 'OFF' });
  await press(await button('Undo'));
  await settle(300);
  expect(await homes()).toEqual([skin]);
  expect(reminder()).toBeNull();
  // The reminder alone, too
  await press(await button(/^Water, /));
  await press(await screen.findByLabelText('No reminder'));
  await press(await button('Save changes'));
  await settle(300);
  expect(reminder()).toMatchObject({ way: 'OFF' });
  expect(await homes()).toEqual([skin]);
});

it('something the main routine has already is added to another one as the same thing', async () => {
  const p = await phone(new Date(2027, 1, 10, 14, 0));
  const quran = await p.habit({ name: 'Quran', kind: 'QURAN', target: 2 }, '2027-02-08');
  const ramadan = await on(p, 'Ramadan', '2027-02-20');
  await openApp(`/plan/version/${ramadan}`);
  await press(await button(/^Add something/));
  await press(await button(/^Quran/));
  await press(await screen.findByLabelText('20 pages'));
  await press(await button('Add it'));
  await settle(200);
  expect(said()).toBe('“Quran” is in Ramadan too. It shows once');
  expect((await p.send<RoutineItem[]>('GET', '/routine/items')).filter((i) => i.kind === 'QURAN')).toHaveLength(1);
  expect(await sizes(p, quran, '2027-02-09', '2027-02-21')).toBe('2 20 20 20 20 20 20 20 20 20 20 20 2');
  await openApp('/today');
  await settle(300);
  expect(within(screen.getByTestId('quran-today')).getByText('20 pages · Ramadan')).toBeTruthy();
});

it('after an update the main routine is there again, and Today says so once', async () => {
  const p = await phone(new Date(2027, 1, 10, 14, 0));
  const walk = await p.habit({ name: 'Walk' }, '2027-02-01');
  const { versions } = await p.send<RoutineCalendar>('POST', '/routine/versions', { kind: 'TRAVEL', name: 'Travel' });
  await p.send('PUT', `/routine/versions/${versions[0]!.id}/items/${walk}`, { as: 'OUT', from: '2027-02-08' });
  // Someone who was here yesterday isn't welcomed back
  await prayed(p, ['2027-02-08', '2027-02-09']);
  // As an app before this one kept it
  p.ledger.calendar.set('me', { switches: [{ id: 'csw-older-app', at: 1, changed: 1, version: versions[0]!.id, start: '2027-02-08', end: '2027-02-15' }], excused: [] });
  expect(await sizes(p, walk, '2027-02-07', '2027-02-12')).toBe('5 out out 5 5 5');
  await openApp('/today');
  await settle(300);
  expect(await screen.findByText('Your main routine is back')).toBeTruthy();
  expect(screen.getByText('Walk')).toBeTruthy();
});

it('one removed takes what was only in it along, and leaves nothing behind as paused', async () => {
  const p = await phone(new Date(2027, 1, 10, 14, 0));
  const read = await p.habit({}, '2027-02-08');
  const id = await on(p, 'Ramadan', '2027-02-15');
  const tarawih = await p.habit({ name: 'Tarawih', ...ONCE, onlyIn: id }, '2027-02-08');
  await openApp(`/plan/version/${id}`);
  await press(await button('Remove it from my plan'));
  await press(await button('Remove it'));
  await settle(200);
  expect(await screen.findByText('Read')).toBeTruthy();
  expect(screen.queryByText('Paused')).toBeNull();
  expect(await sizes(p, read, '2027-02-08', '2027-02-11')).toBe('5 5 5 5');
  expect(await sizes(p, tarawih, '2027-02-08', '2027-02-11')).toBe('1 1 out out');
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
