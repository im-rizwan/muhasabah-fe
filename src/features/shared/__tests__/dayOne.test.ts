jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
import { queryClient } from '@/api/query-client';
import { rhythmKeys } from '@/api/rhythm';
import { useAuthStore } from '@/store/auth';
import { canLogOn, dayOneOf, firstLogDay } from '../dayOne';

const now = new Date(2026, 11, 22, 9);
const joined = (at: Date | null) => useAuthStore.setState({ user: at ? ({ id: 'u1', createdAt: at.toISOString() } as never) : null });

afterEach(() => {
  joined(null);
  queryClient.clear();
});

it('is the day the account was made on the person’s own clock, or an earlier entry', () => {
  // One minute either side of midnight, wherever this runs
  expect(dayOneOf(new Date(2026, 11, 10, 23, 59).toISOString(), null)).toBe('2026-12-10');
  expect(dayOneOf(new Date(2026, 11, 11, 0, 1).toISOString(), null)).toBe('2026-12-11');
  expect(dayOneOf(new Date(2026, 11, 11, 0, 1).toISOString(), '2026-11-30')).toBe('2026-11-30');
  expect(dayOneOf(new Date(2026, 11, 11, 0, 1).toISOString(), '2026-12-20')).toBe('2026-12-11');
  expect(dayOneOf(null, null)).toBeNull();
});

it('is the oldest day that can be logged, and never more than a year back', () => {
  joined(new Date(2026, 11, 18, 20));
  expect(firstLogDay(now)).toBe('2026-12-18');
  // Until it's known that there is nothing older, a link to an older day isn't turned away
  expect(canLogOn('2026-12-17', now)).toBe(true);
  queryClient.setQueryData(rhythmKeys.firstDay, { date: null });
  expect([canLogOn('2026-12-17', now), canLogOn('2026-12-18', now), canLogOn('2026-12-22', now), canLogOn('2026-12-23', now)]).toEqual([false, true, true, false]);
  // Entries from before the account keep their days open
  queryClient.setQueryData(rhythmKeys.firstDay, { date: '2026-12-01' });
  expect(firstLogDay(now)).toBe('2026-12-01');
  joined(new Date(2020, 0, 1));
  expect(firstLogDay(now)).toBe('2025-12-23');
});

it('lets today be logged on a device whose clock is behind', () => {
  joined(new Date(2026, 11, 23, 8));
  expect(canLogOn('2026-12-22', now)).toBe(true);
});
