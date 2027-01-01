/** What runs after an answer while the app is closed: save, plan again, send. */
import { useAuthStore } from '@/store/auth';
import { outbox } from '@/sync';
import { forgetPersonal } from '@/services/personal';
import { memory } from '../memory';
import { sendAnswers } from '../send';
import { DEFAULTS, useReminderSettings } from '../settings';

const mockPhone = { taps: [] as object[], plans: [] as { plan: { owner: string; items: { id: string }[] }; settled: string[] }[] };
jest.mock('../../../../modules/reminders', () => ({
  native: {
    takeTaps: async () => JSON.stringify(mockPhone.taps),
    ackTaps: async () => void (mockPhone.taps = []),
    setPlan: async (plan: string, settled: string[]) => void mockPhone.plans.push({ plan: JSON.parse(plan), settled }),
    clear: async () => undefined,
  },
}));
jest.mock('@/features/shared/prayer-statuses', () => ({ ...jest.requireActual('@/features/shared/prayer-statuses'), savedStatuses: () => [{ id: 'st', name: 'PRAYED_ON_TIME' }] }));
jest.mock('@/sync/definitions', () => ({}));
jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  const stores = new Map<string, unknown>();
  return { ...actual, createKeyValueStorage: (id: string) => stores.get(id) ?? stores.set(id, actual.memoryStorage()).get(id) };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

const USER = { id: 'me', latitude: 28.61, longitude: 77.21, timezone: 'Asia/Kolkata' } as never;
const day = new Date();
const TODAY = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
const tap = { id: 't', item: `${TODAY}/ASR`, action: 'prayed', at: 1, owner: 'me', about: [`${TODAY}/ASR`], data: { kind: 'prayer', date: TODAY, slot: 'ASR', friday: false } };

let flush: jest.SpyInstance;
beforeEach(() => {
  mockPhone.taps = [tap];
  mockPhone.plans = [];
  outbox.clear();
  forgetPersonal({ again: true });
  memory.setBasis('me', { place: { latitude: 28.61, longitude: 77.21, timezone: 'Asia/Kolkata' }, config: { calculationMode: 'AUTOMATIC', apiMethod: 'KARACHI', asrMethod: null, fajrAdjustment: 0, zuhrAdjustment: 0, asrAdjustment: 0, maghribAdjustment: 0, ishaAdjustment: 0 } as never, times: null, routine: [], today: null, done: [] });
  useReminderSettings.setState({ userId: null, settings: DEFAULTS });
  useReminderSettings.getState().load('me');
  useReminderSettings.getState().change({ on: true, offered: true });
  flush = jest.spyOn(outbox, 'flush').mockResolvedValue(undefined as never);
});
afterEach(() => jest.restoreAllMocks());

it('starts the session if the app wasn’t running, saves the answer, plans again without it, and sends', async () => {
  const boot = jest.fn(async () => useAuthStore.setState({ status: 'signedIn', user: USER }));
  useAuthStore.setState({ status: 'booting', user: null, boot: boot as never });
  await sendAnswers();
  expect(boot).toHaveBeenCalledTimes(1);
  expect(outbox.entries).toHaveLength(1);
  expect(mockPhone.taps).toEqual([]);
  expect(mockPhone.plans).toHaveLength(1);
  expect(mockPhone.plans[0]!.plan.owner).toBe('me');
  expect(mockPhone.plans[0]!.plan.items.length).toBeGreaterThan(90);
  expect(mockPhone.plans[0]!.settled).toEqual([`${TODAY}/ASR`]);
  expect(flush).toHaveBeenCalled();
});

it('finds a habit’s own time again after the habit has got its id from the server', async () => {
  const walk = { id: 'srv-w', kind: 'CUSTOM', name: 'Walk', refId: null, part: 'ANY', sortOrder: 0, archivedAt: null, createdAt: '2026-01-01T00:00:00.000Z', spans: [{ startDate: '2026-01-01', endDate: null, unit: 'TIMES', target: 1, days: [0, 1, 2, 3, 4, 5, 6], prayers: [], steps: [] }] };
  memory.setBasis('me', { ...memory.basis('me')!, routine: [walk] as never });
  useReminderSettings.getState().change({ habits: { 'local-w': { way: 'TIMES', at: ['18:00'] } } });
  jest.spyOn(outbox, 'serverIdOf').mockImplementation((id) => (id === 'local-w' ? 'srv-w' : id));
  useAuthStore.setState({ status: 'signedIn', user: USER });
  await sendAnswers();
  const own = mockPhone.plans[0]!.plan.items.filter((i) => i.id.endsWith('/habit/srv-w')) as unknown as { at: string }[];
  expect(own.length).toBeGreaterThan(15);
  expect(own[0]!.at.slice(11)).toBe('18:00');
});

it('leaves the answer with the phone when nobody is signed in', async () => {
  useAuthStore.setState({ status: 'signedOut', user: null });
  await sendAnswers();
  expect(mockPhone.taps).toHaveLength(1);
  expect(outbox.entries).toHaveLength(0);
  expect(flush).not.toHaveBeenCalled();
});

it('gives up waiting for a server that doesn’t answer, with the answer safe in the queue', async () => {
  jest.useFakeTimers();
  useAuthStore.setState({ status: 'signedIn', user: USER });
  flush.mockReturnValue(new Promise(() => undefined));
  const done = sendAnswers();
  await jest.advanceTimersByTimeAsync(15_000);
  await expect(done).resolves.toBeUndefined();
  expect(outbox.entries).toHaveLength(1);
  jest.useRealTimers();
});
