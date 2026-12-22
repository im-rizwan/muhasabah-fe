import { queryClient } from '@/api/query-client';
import { routineKeys } from '@/api/routine';
import { outbox } from '@/sync';
import '../queries';

jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
// Built inside the factory: queries.ts subscribes as it loads
jest.mock('@/sync', () => {
  const listeners: unknown[] = [];
  return {
    ...jest.requireActual('@/sync'),
    outbox: {
      entries: [],
      lastSyncedAt: null,
      subscribe: (l: unknown) => (listeners.push(l), () => undefined),
      emit: (event: unknown) => listeners.forEach((l) => Reflect.apply(l as never, undefined, [event])),
    },
  };
});

const { emit } = outbox as unknown as { emit: (e: object) => void };
const sent = (path: string) => emit({ type: 'sent', entry: { path, method: 'POST', kind: 'x' } });
const stale = (key: readonly unknown[]) => queryClient.getQueryState(key)?.isInvalidated;

afterEach(() => queryClient.clear());

it('reads the goals again once a prayer, or anything a goal counts, has been sent', () => {
  queryClient.setQueryData(routineKeys.goals, [{ id: 'g' }]);
  sent('/tracking/prayers/daily');
  expect(stale(routineKeys.goals)).toBe(false);
  emit({ type: 'drained' });
  expect(stale(routineKeys.goals)).toBe(true);
});

it('asks for nothing when there are no goals, or nothing was logged', () => {
  queryClient.setQueryData(routineKeys.goals, []);
  sent('/tracking/quran');
  emit({ type: 'drained' });
  expect(stale(routineKeys.goals)).toBe(false);
  queryClient.setQueryData(routineKeys.goals, [{ id: 'g' }]);
  sent('/users/profile');
  emit({ type: 'drained' });
  expect(stale(routineKeys.goals)).toBe(false);
});
