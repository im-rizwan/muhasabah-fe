import { deviceIcon, lastActive, sortSessions } from '../devices';

const now = new Date(2026, 11, 15, 15, 0).getTime();
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m, d, h).toISOString();

it('words the last-active time as the designs do', () => {
  expect(lastActive(new Date(now - 60_000).toISOString(), now)).toBe('Active now');
  expect(lastActive(new Date(now - 20 * 60_000).toISOString(), now)).toBe('Last active 20 minutes ago');
  expect(lastActive(at(2026, 11, 15, 9), now)).toBe('Last active 6 hours ago');
  expect(lastActive(at(2026, 11, 14, 23), now)).toBe('Last active yesterday');
  expect(lastActive(at(2026, 11, 10), now)).toBe('Last active 5 days ago');
  expect(lastActive(at(2026, 10, 24), now)).toBe('Last active 3 weeks ago');
  expect(lastActive(at(2026, 7, 1), now)).toBe('Last active 4 months ago');
  expect(lastActive(at(2025, 0, 1), now)).toBe('Last active 1 year ago');
});

it('picks an icon from the backend’s device name', () => {
  expect(deviceIcon({ deviceName: 'iPhone · iOS 18', appVersion: '1.0.0' })).toBe('phone');
  expect(deviceIcon({ deviceName: 'Chrome on Android', appVersion: null })).toBe('phone');
  expect(deviceIcon({ deviceName: 'Safari on macOS', appVersion: null })).toBe('laptop');
  expect(deviceIcon({ deviceName: 'Chrome on Windows', appVersion: null })).toBe('laptop');
  expect(deviceIcon({ deviceName: 'Unknown device', appVersion: null })).toBe('globe');
});

it('puts this device first, then the most recent', () => {
  const s = (id: string, current: boolean, lastUsedAt: string) => ({ id, current, lastUsedAt }) as never;
  const sorted = sortSessions([s('a', false, at(2026, 1, 1)), s('b', true, at(2025, 1, 1)), s('c', false, at(2026, 5, 1))]);
  expect(sorted.map((x: { id: string }) => x.id)).toEqual(['b', 'c', 'a']);
});
