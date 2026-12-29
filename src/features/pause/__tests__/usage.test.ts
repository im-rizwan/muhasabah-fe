import type { PhoneApp, UseDay } from '../../../../modules/pause';
import { decidedNot, minutesWords, totalOf, usageOn, usualDay } from '../usage';

const app = (id: string, name: string, kind: PhoneApp['kind'] = '', canPause = true): PhoneApp => ({ id, name, kind, canPause });
const INSTAGRAM = app('com.instagram.android', 'Instagram');
const MAPS = app('maps', 'Maps');
const CHESS = app('chess', 'Chess', 'game');
const apps = [MAPS, CHESS, INSTAGRAM];
const days: UseDay[] = [
  // Before the phone noted anything
  { day: '2026-12-21', apps: {} },
  { day: '2026-12-22', apps: { maps: 200, 'com.instagram.android': 180 } },
  { day: '2026-12-23', apps: { maps: 200, 'com.instagram.android': 200, chess: 10 } },
  { day: '2026-12-24', apps: { 'com.instagram.android': 12 } },
];

const rows = (at: number) => usageOn(days[at], days, apps).map((u) => [u.app.name, u.minutes, u.usual]);

it('puts the longest open on that day first, with its usual day beside it', () => {
  expect(rows(3)).toEqual([['Instagram', 12, 190], ['Maps', 0, 200], ['Chess', 0, 5]]);
  expect(rows(1)).toEqual([['Maps', 200, 200], ['Instagram', 180, 190], ['Chess', 0, 5]]);
  expect(usageOn(undefined, [], apps).every((u) => u.minutes === 0 && u.usual === 0)).toBe(true);
});

it('takes a usual day from whole days that the phone knows: today isn’t over, and empty days before the first don’t count', () => {
  expect(usualDay(days)).toBe(395);
  expect(totalOf(days[3])).toBe(12);
  // Today alone isn't usual
  expect(usualDay(days.slice(3))).toBeNull();
  expect(usualDay([])).toBeNull();
});

it('says minutes as people do', () => {
  expect([0, 45, 60, 190].map(minutesWords)).toEqual(['0 min', '45 min', '1 h', '3 h 10 min']);
});

it('counts deciding not to open an app on that day only, and nothing when it can’t be read', () => {
  expect(decidedNot('{"2026-12-18":1,"2026-12-24":2}', '2026-12-24')).toBe(2);
  expect(decidedNot('', '2026-12-24')).toBe(0);
});
