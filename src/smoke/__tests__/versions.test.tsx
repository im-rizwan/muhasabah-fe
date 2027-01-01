import '../__testutils__/mocks';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { queryClient } from '@/api/query-client';
import { routineKeys, type RoutineCalendar } from '@/api/routine';
import { outbox } from '@/sync';
import { openApp, press, setUp, tearDown, useSmokeClock } from '../__testutils__/app';
import { SMOKE_IDS, SMOKE_USER } from '../__testutils__/server';

/** The routines beside the main one and excused days, press by press, in the real app: what is sent, and what is on screen at once. */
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

describe('a routine beside the main one', () => {
  it('is made from Plan by its name, is on at once with no last day, and opens there', async () => {
    await setUp();
    await openApp('/plan?section=routine');
    await press(await button(/^Make another routine/));
    await press(await button('Make it'));
    expect(await screen.findByText('Give it a name')).toBeTruthy();
    expect(vars('routine.version.create')).toHaveLength(0);
    await fireEvent.changeText(screen.getByLabelText('What to call it'), '  Evening   walk ');
    await press(await button('Make it'));
    await screen.findByText('In Evening walk');
    expect(vars('routine.version.create')[0]).toMatchObject({ kind: 'OWN', name: 'Evening walk' });
    expect(vars('routine.switch.on')).toMatchObject([{ startDate: DAY, endDate: null }]);
    expect(await button(/^On, Until you turn it off/)).toBeTruthy();
    await press(await button('Remove it from my plan'));
    await press(await button('Remove it'));
    await waitFor(() => expect(calendar().versions.map((v) => v.name)).toEqual(['Travel']));
  });

  it('takes Ramadan’s own days when it’s called that', async () => {
    await setUp();
    await openApp('/plan?section=routine');
    await press(await button(/^Make another routine/));
    await press(await screen.findByLabelText('Ramadan'));
    expect(screen.getByText(/^From 8 February 2027 to 8 March 2027/)).toBeTruthy();
    await press(await button('Make it'));
    await screen.findByText('In Ramadan');
    expect(vars('routine.version.create')[0]).toMatchObject({ kind: 'RAMADAN', name: 'Ramadan' });
    expect(vars('routine.switch.on')).toMatchObject([{ startDate: '2027-02-08', endDate: '2027-03-08' }]);
    expect(screen.getByText('From 8 February 2027 to 8 March 2027')).toBeTruthy();
  });

  it('has no second one of the same name', async () => {
    await setUp();
    await openApp('/plan?section=routine');
    await press(await button(/^Make another routine/));
    await fireEvent.changeText(screen.getByLabelText('What to call it'), 'travel');
    await press(await button('Make it'));
    expect(await screen.findByText('You have one with this name')).toBeTruthy();
    expect(vars('routine.version.create')).toHaveLength(0);
  });

  it('is turned on and off, and can be given a last day and have it taken away', async () => {
    await setUp();
    await openApp(TRAVEL);
    await press(await button('Turn it on'));
    await waitFor(() => expect(vars('routine.switch.on')).toMatchObject([{ versionId: SMOKE_IDS.version, startDate: DAY, endDate: null }]));
    await press(await button(/^On, Until you turn it off/));
    await press(await screen.findByLabelText('2 weeks'));
    await press(await button('Save its days'));
    expect(await screen.findByText('On until 27 December')).toBeTruthy();
    await press(await button(/^On until 27 December/));
    await press(await screen.findByLabelText('Until I turn it off'));
    await press(await button('Save its days'));
    expect(await button(/^On, Until you turn it off/)).toBeTruthy();
    await press(await button('Turn it off'));
    await waitFor(() => expect(vars('routine.switch.move').at(-1)).toMatchObject({ endDate: '2026-12-13' }));
    expect(await button('Turn it on')).toBeTruthy();
  });

  it('says of what was smaller in it before that the main routine holds', async () => {
    await setUp();
    await openApp(TRAVEL);
    expect(await screen.findByText('From before')).toBeTruthy();
    await press(await button('Quran, 1 page · Every day · Morning · Now 2 pages · Every day · Morning'));
    expect(await screen.findByText(/^Your main routine asks for 2 pages · Every day · Morning, and it’s always on/)).toBeTruthy();
    await press(await screen.findByLabelText('5 pages'));
    expect(screen.getByText(/^While Travel is on\. Your main routine has 2 pages/)).toBeTruthy();
    await press(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(vars('routine.version.item')).toHaveLength(1));
    expect(vars('routine.version.item')[0]).toMatchObject({ id: SMOKE_IDS.version, itemId: 'ri-1', plan: { target: 5 } });
    expect(await screen.findByText('More than in your main routine')).toBeTruthy();
  });
});

describe('excused days', () => {
  it('are one press further for anyone, and first for a woman', async () => {
    await setUp();
    await openApp('/plan?section=routine');
    await button(/^Make another routine/);
    expect(screen.queryByRole('button', { name: /^Excused days/ })).toBeNull();
    await press(await button(/^Make another routine/));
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
