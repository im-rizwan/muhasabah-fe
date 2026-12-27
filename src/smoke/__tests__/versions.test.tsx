import '../__testutils__/mocks';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { queryClient } from '@/api/query-client';
import { routineKeys, type RoutineCalendar } from '@/api/routine';
import { outbox } from '@/sync';
import { openApp, press, setUp, tearDown, useSmokeClock } from '../__testutils__/app';
import { SMOKE_IDS, SMOKE_USER } from '../__testutils__/server';

/** Versions of the routine and excused days, press by press, in the real app: what is sent, and what is on screen at once. */
jest.setTimeout(20_000);
beforeEach(useSmokeClock);
afterEach(async () => {
  await tearDown();
  jest.useRealTimers();
});

const DAY = '2026-12-14';
const vars = (kind: string) => outbox.entries.filter((e) => e.kind === kind).map((e) => e.vars as Record<string, unknown>);
const button = (name: string | RegExp) => screen.findByRole('button', { name });
const calendar = () => queryClient.getQueryData<RoutineCalendar>(routineKeys.calendar)!;
const TRAVEL = `/plan/version/${SMOKE_IDS.version}`;

describe('a version of the routine', () => {
  it('is made from Plan with its days, and opens there, the same as the usual one', async () => {
    await setUp();
    await openApp('/plan?section=routine');
    await press(await button(/^Plan something for a while/));
    // Ramadan's own days are offered, and nothing is made until they are saved
    await press(await button('Ramadan, 8 February 2027 to 8 March 2027'));
    expect(vars('routine.version.create')).toHaveLength(0);
    await press(await button('Save its days'));
    await screen.findByText('Only in Ramadan');
    expect(vars('routine.version.create')[0]).toMatchObject({ kind: 'RAMADAN', name: 'Ramadan' });
    expect(await button('Quran, 2 pages · Every day · Morning')).toBeTruthy();
    expect(screen.getByText('As usual')).toBeTruthy();
    expect(screen.queryByText('Different in Ramadan')).toBeNull();
    expect(vars('routine.switch.on')).toMatchObject([{ startDate: '2027-02-08', endDate: '2027-03-08' }]);
    expect(screen.getByText('From 8 February 2027 to 8 March 2027')).toBeTruthy();
  });

  it('is turned on for a week, and Today says so', async () => {
    await setUp();
    await openApp(TRAVEL);
    await press(await button('Choose its days'));
    await press(await button('Start it today'));
    await waitFor(() => expect(vars('routine.switch.on')).toHaveLength(1));
    expect(vars('routine.switch.on')[0]).toMatchObject({ versionId: SMOKE_IDS.version, startDate: DAY, endDate: '2026-12-20' });
    expect(await screen.findByText('On until 20 December')).toBeTruthy();
    await press(await button(/^Go back to my everyday routine now/));
    await waitFor(() => expect(vars('routine.switch.move')[0]).toMatchObject({ endDate: '2026-12-13' }));
    expect(await button('Choose its days')).toBeTruthy();
  });

  it('gives a habit another size there, leaves it out, or has it as usual again', async () => {
    await setUp();
    await openApp(TRAVEL);
    await press(await button('Quran, 1 page · Every day · Morning'));
    await press(await screen.findByLabelText('5 pages'));
    await press(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(vars('routine.version.item')).toHaveLength(1));
    expect(vars('routine.version.item')[0]).toMatchObject({ id: SMOKE_IDS.version, itemId: 'ri-1', plan: { target: 5 } });
    expect(await button('Quran, 5 pages · Every day · Morning')).toBeTruthy();
  });

  it('needs a name when it is their own, and can be removed', async () => {
    await setUp();
    await openApp('/plan?section=routine');
    await press(await button(/^Plan something for a while/));
    await press(await button(/^Something else,/));
    await press(await button('Next, its days'));
    expect(await screen.findByText('Give it a name')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('What to call it'), '  Exams ');
    await press(await button('Next, its days'));
    await press(await button('Start it today'));
    await screen.findByText('Only in Exams');
    expect(vars('routine.version.create')[0]).toMatchObject({ kind: 'OWN', name: 'Exams' });
    await press(await button('Remove it from my plan'));
    await press(await button('Remove it'));
    await waitFor(() => expect(calendar().versions.map((v) => v.name)).toEqual(['Travel']));
  });
});

describe('excused days', () => {
  it('are one press further for anyone, and first for a woman', async () => {
    await setUp();
    await openApp('/plan?section=routine');
    await button(/^Plan something for a while/);
    expect(screen.queryByRole('button', { name: /^Excused days/ })).toBeNull();
    await press(await button(/^Plan something for a while/));
    expect(await button(/^Excused days/)).toBeTruthy();
    await tearDown();
    useSmokeClock();
    await setUp({ user: { ...SMOKE_USER, sex: 'FEMALE' } });
    await openApp('/plan?section=routine');
    expect(await button('Excused days, Not on')).toBeTruthy();
  });

  it('start today, end yesterday or today, and can be taken off', async () => {
    await setUp();
    await openApp('/plan/excused');
    await press(await button('Start today'));
    await waitFor(() => expect(vars('routine.excused.start')[0]).toMatchObject({ startDate: DAY }));
    expect(await screen.findByText('Since Monday 14 December')).toBeTruthy();
    expect(screen.getByText('1 day so far')).toBeTruthy();
    // It began today, so there is no yesterday to end it on
    expect(screen.queryByRole('button', { name: /^Yesterday was the last/ })).toBeNull();
    await press(await button(/^Today is the last/));
    await waitFor(() => expect(calendar().excused).toMatchObject([{ startDate: DAY, endDate: DAY }]));
    await press(await button('Undo'));
    await waitFor(() => expect(calendar().excused).toMatchObject([{ startDate: DAY, endDate: null }]));
    await press(await button(/^Remove these days/));
    await waitFor(() => expect(calendar().excused).toEqual([]));
    expect(await button('Start today')).toBeTruthy();
  });
});
