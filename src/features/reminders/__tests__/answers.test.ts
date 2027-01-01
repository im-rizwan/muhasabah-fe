/**
 * An answer pressed on a reminder, all the way to the server's log: the real
 * queue and write definitions, with a stand-in for the phone's own part. The
 * promises tested: nothing pressed is lost, nothing is logged twice, and what
 * was logged another way is never overwritten.
 */
import { useAuthStore } from '@/store/auth';
import { queryClient } from '@/api/query-client';
import { routineKeys, type RoutineItem } from '@/api/routine';
import { trackingSummaryKeys, type DaySummary } from '@/api/tracking-summary';
import { outbox } from '@/sync';
import { takeAnswers, type Tap } from '../answers';
import { forgetPersonal } from '@/services/personal';
import { atLevel, levelOf } from '../levels';
import { memory, type Basis } from '../memory';
import type { ActionId, HabitTap } from '../plan';
import { readSettings, saveSettings } from '../settings';

const mockTaps: { list: Tap[]; stopBeforeAck: boolean } = { list: [], stopBeforeAck: false };
jest.mock('../../../../modules/reminders', () => ({
  native: {
    takeTaps: async () => JSON.stringify(mockTaps.list),
    ackTaps: async (ids: string[]) => {
      if (mockTaps.stopBeforeAck) throw new Error('the app was stopped here');
      mockTaps.list = mockTaps.list.filter((t) => !ids.includes(t.id));
    },
  },
}));
const mockStatuses: { list: { id: string; name: string }[] | undefined } = { list: undefined };
jest.mock('@/features/shared/prayer-statuses', () => ({ ...jest.requireActual('@/features/shared/prayer-statuses'), savedStatuses: () => mockStatuses.list }));
jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

const DAY = '2026-12-22';
const ME = 'me';
const ALL = [0, 1, 2, 3, 4, 5, 6];
const QURAN: RoutineItem = { id: 'q', kind: 'QURAN', name: 'Quran', refId: null, part: 'ANY', sortOrder: 0, archivedAt: null, createdAt: '2026-12-01T00:00:00.000Z', spans: [{ startDate: '2026-12-01', endDate: null, unit: 'PAGES', target: 2, days: ALL, prayers: [], steps: [] }] };
const TAP_QURAN: HabitTap = { id: 'q', kind: 'QURAN', unit: 'PAGES', target: 2, steps: [], logged: 0 };
const basis = (over: Partial<Basis> = {}): Basis => ({ place: { latitude: null, longitude: null, timezone: null }, config: null, times: null, routine: [QURAN], today: null, done: [], ...over });
const day = (over: Partial<DaySummary> = {}) => ({ date: DAY, dailyPrayers: [], routine: [], quran: [], dhikr: [], otherPrayers: [], fasting: [], charity: [], islamicStudy: [], fitness: [], ...over }) as unknown as DaySummary;

let n = 0;
const press = (over: Partial<Tap>): Tap => {
  const tap = { id: `t${++n}`, item: 'i', action: 'prayed', at: Date.now(), owner: ME, ...over } as Tap;
  mockTaps.list.push(tap);
  return tap;
};
const asr = (action: ActionId = 'prayed', over: Partial<Tap> = {}) => press({ action, about: [`${DAY}/ASR`], data: { kind: 'prayer', date: DAY, slot: 'ASR', friday: false }, ...over });
/** What waits to be sent, as the outbox holds it. */
const waiting = () => outbox.entries.map((e) => ({ kind: e.kind, vars: e.vars as Record<string, unknown> }));

beforeEach(() => {
  mockTaps.list = [];
  mockTaps.stopBeforeAck = false;
  mockStatuses.list = [{ id: 'st-on-time', name: 'PRAYED_ON_TIME' }];
  queryClient.clear();
  outbox.clear();
  forgetPersonal({ again: true });
  memory.setBasis(ME, basis());
});

describe('a prayer', () => {
  it('goes into the queue as its own log, once, and lets the phone forget it', async () => {
    asr();
    await takeAnswers(ME);
    expect(waiting()).toEqual([{ kind: expect.any(String), vars: expect.objectContaining({ date: DAY, prayerName: 'ASR', prayerStatusId: 'st-on-time', blind: true }) }]);
    expect(mockTaps.list).toEqual([]);
    expect(memory.basis(ME)!.done).toEqual([`${DAY}/ASR`]);
  });
  it('logs Friday’s as Jumu’ah or as Dhuhr, whichever was pressed', async () => {
    const data = { kind: 'prayer' as const, date: '2026-12-25', slot: 'ZUHR' as const, friday: true };
    press({ action: 'jumuah', data });
    await takeAnswers(ME);
    expect(waiting()[0]!.vars.prayerName).toBe('JUMMAH');
    outbox.clear();
    press({ action: 'dhuhr', data });
    await takeAnswers(ME);
    expect(waiting()[0]!.vars.prayerName).toBe('ZUHR');
  });
  it('leaves a log that is already there as it is', async () => {
    queryClient.setQueryData(trackingSummaryKeys.day(DAY), day({ dailyPrayers: [{ id: 'srv', prayerName: 'ASR', prayerStatusId: 'st-late', date: `${DAY}T00:00:00.000Z` }] as never }));
    asr();
    await takeAnswers(ME);
    expect(waiting()).toEqual([]);
    expect(mockTaps.list).toEqual([]);
  });
  it('is left alone when the phone knew it was logged, with the app closed', async () => {
    memory.setBasis(ME, basis({ done: [`${DAY}/ASR`] }));
    asr();
    await takeAnswers(ME);
    expect(waiting()).toEqual([]);
  });
  it('waits with the phone while this device has never had the statuses, and isn’t lost', async () => {
    mockStatuses.list = undefined;
    asr();
    expect(await takeAnswers(ME)).toBe(0);
    expect(mockTaps.list).toHaveLength(1);
    mockStatuses.list = [{ id: 'st-on-time', name: 'PRAYED_ON_TIME' }];
    expect(await takeAnswers(ME)).toBe(1);
    expect(waiting()).toHaveLength(1);
  });
  it('is not logged twice when the app stops before the phone lets go of the answer', async () => {
    asr();
    mockTaps.stopBeforeAck = true;
    await expect(takeAnswers(ME)).rejects.toThrow();
    mockTaps.stopBeforeAck = false;
    await takeAnswers(ME);
    expect(waiting()).toHaveLength(1);
  });
  it('is taken back by Undo, and may be asked about again', async () => {
    const tap = asr();
    await takeAnswers(ME);
    press({ action: 'undo', of: tap.id, about: tap.about });
    await takeAnswers(ME);
    // The log had not been sent: the two cancel out
    expect(waiting()).toEqual([]);
    expect(memory.basis(ME)!.done).toEqual([]);
  });
});

describe('habits', () => {
  it('are set to their size for the day, without lowering what is there', async () => {
    press({ action: 'done', about: [`${DAY}/habit/q`], data: { kind: 'habits', date: DAY, items: [TAP_QURAN] } });
    await takeAnswers(ME);
    expect(waiting()[0]!.vars).toMatchObject({ itemId: 'q', date: DAY, amount: 2, unit: 'PAGES', raise: true });
  });
  it('are left alone when they are done already', async () => {
    queryClient.setQueryData(routineKeys.items, [QURAN]);
    queryClient.setQueryData(trackingSummaryKeys.day(DAY), day({ routine: [{ itemId: 'q', date: DAY, amount: 5, unit: 'PAGES', steps: [] }] }));
    press({ action: 'alldone', data: { kind: 'habits', date: DAY, items: [TAP_QURAN] } });
    await takeAnswers(ME);
    expect(waiting()).toEqual([]);
  });
  it('go back with Undo to what they held before, not to nothing', async () => {
    queryClient.setQueryData(routineKeys.items, [QURAN]);
    queryClient.setQueryData(trackingSummaryKeys.day(DAY), day({ routine: [{ itemId: 'q', date: DAY, amount: 1, unit: 'PAGES', steps: [] }] }));
    const tap = press({ action: 'done', data: { kind: 'habits', date: DAY, items: [TAP_QURAN] } });
    await takeAnswers(ME);
    press({ action: 'undo', of: tap.id });
    await takeAnswers(ME);
    expect(waiting().at(-1)!.vars).toMatchObject({ itemId: 'q', amount: 1, raise: false });
  });
  it('go back to what the phone last knew when the app was closed all along', async () => {
    memory.setBasis(ME, basis({ today: day({ routine: [{ itemId: 'q', date: DAY, amount: 1, unit: 'PAGES', steps: [] }] }) }));
    const tap = press({ action: 'done', data: { kind: 'habits', date: DAY, items: [TAP_QURAN] } });
    await takeAnswers(ME);
    press({ action: 'undo', of: tap.id });
    await takeAnswers(ME);
    expect(waiting().at(-1)!.vars).toMatchObject({ itemId: 'q', amount: 1, raise: false });
  });
  it('"Not today" logs nothing, and stops the asking', async () => {
    press({ action: 'skip', at: Date.now(), about: ['2099-01-01/habit/q'] });
    await takeAnswers(ME);
    expect(waiting()).toEqual([]);
    expect(memory.skipped(ME, '2099-01-01')).toEqual(['2099-01-01/habit/q']);
  });
});

it('never puts one person’s answer into another’s log', async () => {
  asr('prayed', { owner: 'someone-else' });
  await takeAnswers(ME);
  expect(waiting()).toEqual([]);
  expect(mockTaps.list).toEqual([]);
});

it('Done on a Friday, on a reminder that names nothing: Dhuhr for a woman, Jumu’ah for a man, and what was pressed when it was named', async () => {
  const friday = (sex: 'FEMALE' | 'MALE', action: ActionId) => {
    useAuthStore.setState({ user: { ...useAuthStore.getState().user, id: ME, sex } as never });
    press({ action, about: ['2026-12-25/ZUHR'], data: { kind: 'prayer', date: '2026-12-25', slot: 'ZUHR', friday: true } });
  };
  for (const [sex, action, prayerName] of [['FEMALE', 'prayed', 'ZUHR'], ['MALE', 'prayed', 'JUMMAH'], ['FEMALE', 'jumuah', 'JUMMAH'], ['MALE', 'dhuhr', 'ZUHR']] as const) {
    outbox.clear();
    memory.setBasis(ME, basis());
    friday(sex, action);
    await takeAnswers(ME);
    expect(waiting().map((e) => e.vars.prayerName)).toEqual([prayerName]);
  }
});

describe('the details a reminder asks for', () => {
  beforeEach(() => {
    mockStatuses.list = [
      { id: 'st-on-time', name: 'PRAYED_ON_TIME' },
      { id: 'st-late', name: 'PRAYED_LATE' },
      { id: 'st-qada', name: 'QADA' },
    ];
  });
  const MASJID = { id: 'm', name: 'Masjid', isDefault: true };
  const place = (of: string) => press({ action: 'at:m', about: [], of, data: { kind: 'place', date: DAY, slot: 'ASR', places: [MASJID] } });

  it('logs later and made up as what they are', async () => {
    asr('later');
    press({ action: 'madeup', about: [`${DAY}/FAJR`], data: { kind: 'prayer', date: DAY, slot: 'FAJR', friday: false } });
    await takeAnswers(ME);
    expect(waiting().map((w) => w.vars.statusName)).toEqual(['PRAYED_LATE', 'QADA']);
  });

  it('adds the place to the log the first answer made, also when both are read at once', async () => {
    const first = asr('prayed');
    place(first.id);
    await takeAnswers(ME);
    const [log, edit] = outbox.entries;
    expect(edit!.vars).toMatchObject({ id: log!.clientId, date: DAY, body: { prayerLocationId: 'm' } });
    expect(mockTaps.list).toEqual([]);
  });

  it('leaves the place of a prayer that was logged another way alone', async () => {
    memory.setBasis(ME, basis({ done: [`${DAY}/ASR`] }));
    const first = asr('prayed');
    place(first.id);
    await takeAnswers(ME);
    expect(waiting()).toEqual([]);
  });

  it('"All five" logs what isn’t logged yet, once, and Undo takes all of it back', async () => {
    memory.setBasis(ME, basis({ done: [`${DAY}/FAJR`] }));
    const all = press({ action: 'all', about: [], data: { kind: 'prayers', date: DAY, slots: ['FAJR', 'ZUHR', 'ASR'] } });
    mockTaps.stopBeforeAck = true;
    await expect(takeAnswers(ME)).rejects.toThrow();
    mockTaps.stopBeforeAck = false;
    await takeAnswers(ME);
    expect(waiting().map((w) => w.vars.prayerName)).toEqual(['ZUHR', 'ASR']);
    press({ action: 'undo', of: all.id, about: [] });
    await takeAnswers(ME);
    expect(waiting().filter((w) => w.kind === 'today.prayers.log')).toEqual([]);
  });

  it('"One by one" and "Not yet" log nothing; "In an hour" calls off the second asking', async () => {
    press({ action: 'one', about: [], data: { kind: 'prayers', date: DAY, slots: ['FAJR'] } });
    asr('notyet');
    jest.useFakeTimers({ now: new Date(2026, 11, 22, 12, 0), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    press({ action: 'notyet', item: `${DAY}/habit/q/now`, data: { kind: 'habits', date: DAY, items: [TAP_QURAN] } });
    await takeAnswers(ME);
    jest.useRealTimers();
    expect(waiting()).toEqual([]);
    expect(memory.skipped(ME, DAY)).toEqual([`${DAY}/habit/q/now/again`]);
  });

  it('"Fewer" goes down one level, once', async () => {
    saveSettings(ME, { on: true, ...atLevel('always', readSettings(ME)) });
    press({ action: 'fewer', about: [], data: { kind: 'level' } });
    mockTaps.stopBeforeAck = true;
    await expect(takeAnswers(ME)).rejects.toThrow();
    mockTaps.stopBeforeAck = false;
    await takeAnswers(ME);
    expect(levelOf(readSettings(ME))).toBe('close');
  });
});

describe('some of a day’s amount', () => {
  const WATER: RoutineItem = { ...QURAN, id: 'w', kind: 'FOOD', name: 'Drink water', spans: [{ ...QURAN.spans[0]!, unit: 'COUNT', target: 8, word: 'glasses' }] };
  const glass = (action: ActionId, nth = 0, over: Partial<Tap> = {}) =>
    press({ action, about: [`${DAY}/habit/w/nudge/${nth}`], data: { kind: 'part', date: DAY, item: { id: 'w', kind: 'FOOD', unit: 'COUNT', target: 8, steps: [], logged: 0 }, rest: true }, ...over });
  beforeEach(() => memory.setBasis(ME, basis({ routine: [WATER] })));

  it('adds each press to the last one, with the app closed all day', async () => {
    glass('add:1');
    await takeAnswers(ME);
    glass('add:2', 1);
    await takeAnswers(ME);
    expect(waiting().map((w) => w.vars)).toMatchObject([{ itemId: 'w', amount: 1, raise: true }, { itemId: 'w', amount: 3, raise: true }]);
    // The next plan knows it too
    expect(memory.basis(ME)!.today!.routine).toEqual([{ itemId: 'w', date: DAY, amount: 3, unit: 'COUNT', steps: [] }]);
  });

  it('adds to what was logged in the app, and Undo takes back only its own', async () => {
    memory.setBasis(ME, basis({ routine: [WATER], today: day({ routine: [{ itemId: 'w', date: DAY, amount: 4, unit: 'COUNT', steps: [] }] }) }));
    const first = glass('add:1');
    glass('add:2', 1);
    press({ action: 'undo', of: first.id, about: first.about });
    await takeAnswers(ME);
    expect(waiting().map((w) => w.vars.amount)).toEqual([5, 7, 6]);
  });

  it('is counted once, however often the phone hands it over', async () => {
    glass('add:1');
    mockTaps.stopBeforeAck = true;
    await expect(takeAnswers(ME)).rejects.toThrow();
    mockTaps.stopBeforeAck = false;
    await takeAnswers(ME);
    expect(waiting()).toHaveLength(1);
  });

  it('"Enough today" is about all of the day’s', async () => {
    glass('skip');
    await takeAnswers(ME);
    expect(memory.skipped(ME, '2000-01-01')).toContain(`${DAY}/habit/w`);
    expect(waiting()).toEqual([]);
  });
});
