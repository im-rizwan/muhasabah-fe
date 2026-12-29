import '../__testutils__/mocks';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import { queryClient } from '@/api/query-client';
import { routineKeys, type Goal, type RoutineItem } from '@/api/routine';
import { trackingSummaryKeys, type DaySummary } from '@/api/tracking-summary';
import { outbox } from '@/sync';
import { openApp, press, settle, setUp, tearDown, useSmokeClock } from '../__testutils__/app';
import { setServerMode } from '../__testutils__/server';

/**
 * What the routine sends, press by press, in the real app. The smoke server
 * takes no writes, so each one waits in the outbox, where it can be read.
 */
beforeEach(useSmokeClock);
afterEach(async () => {
  await tearDown();
  queryClient.setQueryDefaults(routineKeys.items, {});
  jest.useRealTimers();
});

const DAY = '2026-12-14';
const sent = (kind: string) => outbox.entries.filter((e) => e.kind === kind);
const vars = (kind: string) => sent(kind).map((e) => e.vars as Record<string, unknown>);
const button = (name: string | RegExp) => screen.findByRole('button', { name });
/** Changes what the account holds, as if it had always been so. Only in memory, so the routine isn't read again in that test: that would bring the old one back. */
const hold = async (change: (item: RoutineItem) => RoutineItem) => {
  queryClient.setQueryDefaults(routineKeys.items, { staleTime: Infinity });
  await act(async () => void queryClient.setQueryData<RoutineItem[]>(routineKeys.items, (list) => list?.map(change)));
  await settle();
};

describe('starting small', () => {
  it('asks for the five prayers on every day, and leaves room on the rest', async () => {
    await setUp({ server: 'empty' });
    await openApp('/plan/start');
    await press(await screen.findByRole('checkbox', { name: /^The five prayers/ }));
    await press(screen.getByRole('checkbox', { name: /^Quran/ }));
    await press(screen.getByRole('button', { name: 'Start with these 2' }));
    await waitFor(() => expect(vars('routine.goal.create')).toHaveLength(2));
    expect(vars('routine.goal.create').map((v) => [v.title, v.target])).toEqual([['The five prayers for a month', 30], ['Quran for a month', 24]]);
  });

  it('never lets another prayer count as Witr when its list can’t be read', async () => {
    await setUp({ server: 'empty' });
    setServerMode('offline');
    await openApp('/plan/start');
    await press(await screen.findByRole('checkbox', { name: /^Witr/ }));
    await press(screen.getByRole('button', { name: 'Start with this one' }));
    await waitFor(() => expect(vars('routine.item.create')).toHaveLength(1));
    expect(vars('routine.item.create')[0]).toMatchObject({ kind: 'CUSTOM', name: 'Witr', refId: null });
  });
});

describe('making the first routine your own', () => {
  const start = async () => {
    await setUp({ server: 'empty' });
    await openApp('/plan/start');
    await screen.findByRole('checkbox', { name: /^Quran/ });
  };
  const begin = async (words: string) => {
    await press(screen.getByRole('button', { name: words }));
    await waitFor(() => expect(vars('routine.item.create').length).toBeGreaterThan(0));
    return vars('routine.item.create');
  };

  it('takes any size, unit, days and time for something suggested, and ticks it', async () => {
    await start();
    await press(screen.getByRole('button', { name: 'Set up Quran, 1 page a day' }));
    await press(await screen.findByText('Verses'));
    // Any number, typed
    await act(async () => void fireEvent.changeText(screen.getByDisplayValue('5'), '7'));
    await press(screen.getByText('Evening'));
    await press(screen.getByRole('button', { name: 'Done' }));
    expect(await screen.findByRole('checkbox', { name: 'Quran, 7 verses · Every day · Evening', checked: true })).toBeTruthy();
    expect((await begin('Start with this one'))[0]).toMatchObject({ kind: 'QURAN', unit: 'VERSES', target: 7, part: 'EVENING' });
    // For how long is asked once, for all of them
    expect(vars('routine.goal.create')).toEqual([expect.objectContaining({ title: 'Quran for a month' })]);
  });

  it('adds a dhikr of their own, which counts by its name, and a habit of their own', async () => {
    await start();
    await press(screen.getByRole('button', { name: /^Add something else/ }));
    await press(await button(/^A dhikr of my own/));
    await press(await button('Done'));
    expect(screen.getByText('Give it a name')).toBeTruthy();
    await act(async () => void fireEvent.changeText(screen.getByLabelText('What to call it'), 'Salawat at noon'));
    await press(screen.getByLabelText('100 times'));
    await press(screen.getByRole('button', { name: 'Done' }));
    expect(await screen.findByRole('checkbox', { name: 'Salawat at noon, 100 times · Every day', checked: true })).toBeTruthy();
    await press(screen.getByRole('button', { name: /^Add something else/ }));
    await press(await button(/^Something of my own/));
    const field = await screen.findByLabelText('What to call it');
    await act(async () => void fireEvent.changeText(field, 'Stretch'));
    await press(screen.getByRole('togglebutton', { name: 'Sunday' }));
    await press(screen.getByRole('button', { name: 'Done' }));
    await screen.findByRole('checkbox', { name: /^Stretch/, checked: true });
    const items = await begin('Start with these 2');
    const added = sent('lists.add');
    expect(added.map((e) => e.vars)).toEqual([expect.objectContaining({ list: 'dhikr-types', name: 'Salawat at noon' })]);
    expect(items[0]).toMatchObject({ kind: 'DHIKR', name: 'Salawat at noon', refId: added[0]!.clientId, unit: 'COUNT', target: 100, sortOrder: 0 });
    expect(items[1]).toMatchObject({ kind: 'CUSTOM', name: 'Stretch', days: [1, 2, 3, 4, 5, 6], sortOrder: 1 });
  });

  it('sends a name once when two things count by it', async () => {
    await start();
    for (const name of ['Salawat', 'salawat ']) {
      await press(screen.getByRole('button', { name: /^Add something else/ }));
      await press(await button(/^A dhikr of my own/));
      const field = await screen.findByLabelText('What to call it');
      await act(async () => void fireEvent.changeText(field, name));
      await press(screen.getByRole('button', { name: 'Done' }));
      await screen.findByRole('checkbox', { name: new RegExp(`^${name.trim()},`), checked: true });
    }
    const items = await begin('Start with these 2');
    expect(sent('lists.add')).toHaveLength(1);
    expect(new Set(items.map((i) => i.refId))).toEqual(new Set([sent('lists.add')[0]!.clientId]));
  });

  it('leaves something out again, and forgets what was set', async () => {
    await start();
    await press(screen.getByRole('checkbox', { name: /^Istighfar/ }));
    await press(screen.getByRole('button', { name: /^Set up Istighfar, 33 times/ }));
    await press(await screen.findByLabelText('300 times'));
    await press(screen.getByRole('button', { name: 'Done' }));
    await press(await button(/^Set up Istighfar, 300 times/));
    await press(await button('Leave it out'));
    expect(await screen.findByRole('checkbox', { name: 'Istighfar, 33 a day', checked: false })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Choose at least one' })).toBeDisabled();
  });
});

describe('a tick', () => {
  it('adds without taking away what another device counted, and clears only when asked to', async () => {
    await setUp();
    await openApp('/today');
    const circle = await screen.findByRole('checkbox', { name: /^Quran/ });
    await press(circle);
    await waitFor(() => expect(vars('routine.day.set')).toHaveLength(1));
    expect(sent('routine.day.set')[0]!.body).toMatchObject({ raise: true });
    await press(await screen.findByRole('checkbox', { name: /^Quran/ }));
    await waitFor(() => expect(vars('routine.day.set').length).toBeGreaterThan(1));
    expect(vars('routine.day.set').at(-1)).toMatchObject({ amount: 0, raise: false });
  });
});

describe('a count under way', () => {
  const counter = async () => {
    await setUp();
    await openApp('/today');
    await screen.findByRole('checkbox', { name: /^Quran/ });
    await hold((i) => ({ ...i, kind: 'DHIKR', name: 'Istighfar', spans: [{ ...i.spans[0]!, unit: 'COUNT', target: 100 }] }));
    await press(await button(/^Istighfar/));
    await screen.findByLabelText('Add 10');
  };
  const counted = (amount: number, itemId = 'ri-1') =>
    act(async () => void queryClient.setQueryData<DaySummary>(trackingSummaryKeys.day(DAY), (d) => d && { ...d, routine: [{ itemId, date: DAY, amount, unit: 'COUNT', steps: [] }] }));

  it('goes on from what another device counted, also when that comes in halfway', async () => {
    await counter();
    await counted(0);
    await settle();
    await press(screen.getByLabelText('Add 10'));
    await counted(80);
    await settle();
    await press(screen.getByLabelText('Add 10'));
    await waitFor(() => expect(vars('routine.day.set')).toHaveLength(1), { timeout: 3000 });
    expect(vars('routine.day.set')[0]).toMatchObject({ amount: 100, raise: true });
  });

  it('keeps what was counted while the thing itself was being saved', async () => {
    await counter();
    await counted(0);
    await settle();
    await press(screen.getByLabelText('Add 10'));
    await press(screen.getByLabelText('Add 10'));
    // Its own id comes in place of the one it was made with
    jest.spyOn(outbox, 'serverIdOf').mockImplementation((id) => (id === 'ri-1' ? 'ri-9' : id));
    await hold((i) => ({ ...i, id: 'ri-9' }));
    await press(screen.getByLabelText('Add 10'));
    await waitFor(() => expect(vars('routine.day.set').at(-1)).toMatchObject({ amount: 30 }), { timeout: 3000 });
    jest.mocked(outbox.serverIdOf).mockRestore();
  });
});

describe('a new size', () => {
  it('starts tomorrow when today is done, also when changed from another day', async () => {
    await setUp();
    await openApp('/today');
    // Done today: 2 pages of 2
    await press(await screen.findByRole('checkbox', { name: /^Quran/ }));
    await waitFor(() => expect(vars('routine.day.set')).toHaveLength(1));
    await tearDownScreenAndOpen('/rhythm/day/2026-12-13');
    await press(await button(/^Quran, 2 pages/));
    await press(await button('Change its size or days'));
    expect(await screen.findByText('Today’s is done already, so a new size starts tomorrow.')).toBeTruthy();
    await press(screen.getByLabelText('4 pages'));
    await press(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(vars('routine.item.plan')).toHaveLength(1));
    expect(vars('routine.item.plan')[0]).toMatchObject({ from: '2026-12-15', target: 4 });
  });

  it('leaves a paused thing paused', async () => {
    await setUp();
    await openApp('/plan?section=routine');
    await screen.findByText('What you always do, each on its own days.');
    await hold((i) => ({ ...i, spans: [{ ...i.spans[0]!, endDate: '2026-12-10' }] }));
    await press(await button('Quran, 2 pages · Every day · Morning'));
    await press(await screen.findByLabelText('4 pages'));
    await press(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(vars('routine.item.pause')).toHaveLength(1));
    const [item] = queryClient.getQueryData<RoutineItem[]>(routineKeys.items)!;
    expect(item!.spans.at(-1)).toMatchObject({ target: 4, startDate: '2026-12-15', endDate: DAY });
    expect(vars('routine.item.plan')[0]).toMatchObject({ from: '2026-12-15' });
    expect(screen.getByText('Paused')).toBeTruthy();
  });

  it('undoes taking out a paused thing back to paused', async () => {
    await setUp();
    await openApp('/plan?section=routine');
    await screen.findByText('What you always do, each on its own days.');
    await hold((i) => ({ ...i, spans: [{ ...i.spans[0]!, endDate: '2026-12-10' }] }));
    await press(await button('Quran, 2 pages · Every day · Morning'));
    await press(await button('Take it out of my routine'));
    await press(await button('Undo'));
    await waitFor(() => expect(screen.getByText('Paused')).toBeTruthy());
    const [item] = queryClient.getQueryData<RoutineItem[]>(routineKeys.items)!;
    expect(item).toMatchObject({ archivedAt: null });
    expect(item!.spans.at(-1)!.endDate).not.toBeNull();
  });
});

describe('every few days', () => {
  it('says that another device needs the update first, only when it is chosen', async () => {
    await setUp();
    await openApp('/plan?section=routine');
    await press(await button('Quran, 2 pages · Every day · Morning'));
    await screen.findByText('Every few days');
    expect(screen.queryByText(/on another device, update it there first/)).toBeNull();
    await press(screen.getByText('Every few days'));
    expect(await screen.findByText(/on another device, update it there first/)).toBeTruthy();
    await press(screen.getByText('Days of the week'));
    expect(screen.queryByText(/on another device, update it there first/)).toBeNull();
  });
});

describe('a goal deleted by mistake', () => {
  it('comes back let go when it was let go', async () => {
    await setUp();
    await openApp('/plan?section=goals');
    await screen.findByText('On your way');
    await act(async () => void queryClient.setQueryData<Goal[]>(routineKeys.goals, (list) => list?.map((g) => ({ ...g, endedOn: '2026-12-10' }))));
    await settle();
    await press(await button(/^Quran for a month/));
    await press(await button('Delete this goal'));
    await press(await button('Undo'));
    await waitFor(() => expect(queryClient.getQueryData<Goal[]>(routineKeys.goals)).toMatchObject([{ title: 'Quran for a month', endedOn: '2026-12-10' }]));
  });
});

describe('offline, closed and opened again', () => {
  it('still shows what was added and not sent', async () => {
    await setUp();
    await openApp('/plan?section=routine');
    await press(await button('Add to your routine'));
    await press(await button(/^Move,/));
    await press(await button('Add to my routine'));
    await waitFor(() => expect(sent('routine.item.create')).toHaveLength(1));
    setServerMode('offline');
    await tearDownScreenAndOpen('/plan?section=routine');
    await screen.findByText('What you always do, each on its own days.');
    expect(await button('Move, 15 minutes · Every day')).toBeTruthy();
    expect(await button('Quran, 2 pages · Every day · Morning')).toBeTruthy();
  });
});

describe('a counter left open past midnight', () => {
  it('keeps each day’s count on its own day', async () => {
    jest.setSystemTime(new Date(2026, 11, 14, 23, 59, 30));
    const listeners = new Set<(state: AppStateStatus) => void>();
    const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((type, listener) => {
      if (type === 'change') listeners.add(listener as (state: AppStateStatus) => void);
      return { remove: () => listeners.delete(listener as (state: AppStateStatus) => void) } as never;
    });
    await setUp();
    await openApp('/today');
    await screen.findByRole('checkbox', { name: /^Quran/ });
    await hold((i) => ({ ...i, kind: 'DHIKR', name: 'Istighfar', spans: [{ ...i.spans[0]!, unit: 'COUNT', target: 100 }] }));
    await press(await button(/^Istighfar/));
    await press(await screen.findByLabelText('Add 33'));
    jest.setSystemTime(new Date(2026, 11, 15, 0, 0, 30));
    await act(async () => [...listeners].forEach((l) => l('active')));
    await settle(400);
    await press(await screen.findByLabelText('Add 10'));
    await settle(400);
    await waitFor(() => expect(vars('routine.day.set').map((v) => [v.date, v.amount])).toEqual([[DAY, 34], ['2026-12-15', 10]]));
    spy.mockRestore();
  });
});

/** The app closed and opened again: nothing in memory but what the device keeps. */
async function tearDownScreenAndOpen(url: string) {
  await act(async () => screen.unmount());
  const day = queryClient.getQueryData(trackingSummaryKeys.day(DAY));
  queryClient.clear();
  if (day) queryClient.setQueryData(trackingSummaryKeys.day(DAY), day);
  await openApp(url);
}
