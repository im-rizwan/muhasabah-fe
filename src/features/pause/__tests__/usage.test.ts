import type { PhoneApp, UseDay } from '../../../../modules/pause';
import { averageOf, minutesWords, suggest, totalOf, turnedBack, usageOf } from '../usage';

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

it('takes the average over whole days that the phone knows: today isn’t over, and empty days before the first don’t count', () => {
  expect(usageOf(days, apps).map((u) => [u.app.name, u.average, u.today])).toEqual([['Maps', 200, 0], ['Instagram', 190, 12], ['Chess', 5, 0]]);
  expect(averageOf(days)).toBe(395);
  expect(totalOf(days[3])).toBe(12);
});

it('uses today when it is all there is', () => {
  expect(averageOf(days.slice(3))).toBe(12);
  expect(averageOf([])).toBe(0);
  expect(usageOf([], apps).every((u) => u.average === 0 && u.today === 0)).toBe(true);
});

it('suggests a pause only before the kind of app people want help with, opened half an hour a day or more, and once it’s chosen no longer', () => {
  const use = usageOf(days, apps);
  expect(suggest(use, {})?.app).toBe(INSTAGRAM);
  expect(suggest(use, { [INSTAGRAM.id]: 'Instagram' })).toBeNull();
  expect(suggest(usageOf(days, [{ ...INSTAGRAM, canPause: false }]), {})).toBeNull();
});

it('says minutes as people do', () => {
  expect([0, 45, 60, 190].map(minutesWords)).toEqual(['0 min', '45 min', '1 h', '3 h 10 min']);
});

it('counts turning back over the last days only, and nothing when it can’t be read', () => {
  expect(turnedBack('{"2026-12-10":4,"2026-12-18":1,"2026-12-24":2}', '2026-12-18')).toBe(3);
  expect(turnedBack('', '2026-12-18')).toBe(0);
});
