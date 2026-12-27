import { prayerTimes, type PrayerBasis } from '../prayers';

jest.mock('@/services/kv-storage', () => ({ createKeyValueStorage: () => jest.requireActual('@/services/kv-storage').memoryStorage() }));

const pune: PrayerBasis = { place: { latitude: 18.52, longitude: 73.86, timezone: 'Asia/Kolkata' }, config: { calculationMode: 'AUTOMATIC', apiMethod: 'KARACHI', asrMethod: 'HANAFI' } as PrayerBasis['config'], times: null };
// A Sunday
const DAY = '2026-12-27';
const of = (day: string, basis = pune) => prayerTimes(DAY, basis).filter((t) => t.key.startsWith(day));

it('knows the coming weeks, one after another', () => {
  const all = prayerTimes(DAY, pune);
  expect(all).toHaveLength(22 * 5);
  for (const [i, t] of all.entries()) {
    expect(t.from < t.until).toBe(true);
    if (i) expect(all[i - 1]!.until <= t.from).toBe(true);
  }
});

it('says when a time ends only where the app does: not for Isha, nor Friday’s Dhuhr', () => {
  const [fajr, zuhr, asr, maghrib, isha] = of(DAY);
  expect([fajr, zuhr, asr, maghrib, isha].map((t) => t!.title)).toEqual(['Fajr is in', 'Dhuhr is in', 'Asr is in', 'Maghrib is in', 'Isha is in']);
  for (const t of [fajr, zuhr, asr, maghrib]) expect(t!.body).toMatch(/^Until \d+:\d\d\u00a0[AP]M$/);
  expect(isha!.body).toBe('');
  expect(asr!.until).toBe(maghrib!.from);
  expect(of('2027-01-01')[1]).toMatchObject({ title: 'It’s Friday, and Dhuhr is in', body: '' });
});

it('says nothing of Isha after the middle of the night, nor between sunrise and Dhuhr', () => {
  const [fajr, zuhr, , , isha] = of(DAY);
  expect(isha!.until >= '2026-12-27T23:00' && isha!.until < '2026-12-28T01:00').toBe(true);
  expect(fajr!.until < '2026-12-27T07:30' && zuhr!.from > '2026-12-27T12:00').toBe(true);
});

it('says nothing on excused days, nor when the times aren’t known', () => {
  const days = new Set(prayerTimes(DAY, { ...pune, excused: (d) => d === DAY }).map((t) => t.key.slice(0, 10)));
  expect(days.has(DAY)).toBe(false);
  expect(days.has('2026-12-28')).toBe(true);
  expect(prayerTimes(DAY, { ...pune, place: { latitude: null, longitude: null, timezone: null } })).toEqual([]);
});

it('goes on where the sun hardly sets', () => {
  const north = prayerTimes('2026-06-21', { ...pune, place: { latitude: 59.9, longitude: 10.75, timezone: 'Europe/Oslo' } });
  expect(north.length).toBeGreaterThan(60);
  for (const t of north) expect(t.from < t.until).toBe(true);
});
