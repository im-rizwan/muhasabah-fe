import { create } from 'axios';
import { checkResponse } from '@/api/validation';
import { loggedAnything } from '@/features/today/also-today';
import { SMOKE_DAY, SMOKE_USER } from '@/smoke/__testutils__/server';
import { World, WORLDS } from '../world';

/** The test copy's working account has to answer as the real API does, or what we see in it isn't the app. */
const READS = [
  '/auth/session', '/users/profile', '/auth/sessions', '/users/onboarding/status', '/prayer-times/config', '/prayer-times/today',
  '/reference/countries', '/reference/prayer-statuses', '/reference/quran-activity-types', '/reference/fitness-intensities', '/reference/surahs', '/reference/task-statuses', '/reference/task-priorities',
  '/tracking/summary?date=2026-12-14', '/tracking/summary/days?startDate=2026-12-01&endDate=2026-12-14', '/tracking/summary/insights?startDate=2026-10-01&endDate=2026-12-14', '/tracking/summary/first-day', '/routine/items', '/routine/goals', '/reminders',
  ...['prayers/daily', 'prayers/other', 'quran', 'dhikr', 'fasting', 'charity', 'islamic-study', 'skills', 'sleep', 'fitness', 'nutrition', 'fitrah-practices', 'intentions', 'tasks'].map((t) => `/tracking/${t}?startDate=2026-11-01&endDate=2026-12-31&limit=100`),
  ...['prayer-locations', 'other-prayer-types', 'dhikr-types', 'fasting-types', 'charity-types', 'islamic-study-subjects', 'study-modes', 'fitness-activities', 'nutrition-foods', 'fitrah-practices', 'skills', 'intentions'].map((l) => `/customization/${l}?includeArchived=true`),
];

describe.each(WORLDS)('the %s account', (kind) => {
  const world = new World(kind, SMOKE_DAY, SMOKE_USER);
  const http = create({ adapter: world.adapter });

  it('answers every read as the API contract has it', async () => {
    for (const read of READS) {
      const [url, query = ''] = read.split('?');
      const res = await http.get(url!, { params: Object.fromEntries(new URLSearchParams(query)) });
      expect(() => checkResponse('GET', url, res.status, res.data)).not.toThrow();
    }
    const skill = (await http.get('/customization/skills')).data.data[0];
    if (!skill) return;
    const topics = await http.get(`/customization/skills/${skill.id}/topics`);
    expect(() => checkResponse('GET', `/customization/skills/${skill.id}/topics`, topics.status, topics.data)).not.toThrow();
  }, 30_000);
});

it('keeps what is written: a prayer logged, changed and cleared', async () => {
  const world = new World('fresh', SMOKE_DAY, SMOKE_USER);
  const http = create({ adapter: world.adapter });
  const day = async () => (await http.get('/tracking/summary', { params: { date: SMOKE_DAY } })).data.data.dailyPrayers;
  const made = await http.post('/tracking/prayers/daily', { prayerName: 'FAJR', prayerStatusId: 'PRAYED_ON_TIME', date: SMOKE_DAY });
  checkResponse('POST', '/tracking/prayers/daily', made.status, made.data);
  expect(await day()).toHaveLength(1);
  const id = made.data.data.id;
  const put = await http.put(`/tracking/prayers/daily/${id}`, { prayerStatusId: 'QADA' });
  checkResponse('PUT', `/tracking/prayers/daily/${id}`, put.status, put.data);
  expect((await day())[0].prayerStatus.name).toBe('QADA');
  const gone = await http.delete(`/tracking/prayers/daily/${id}`);
  checkResponse('DELETE', `/tracking/prayers/daily/${id}`, gone.status, gone.data);
  expect(await day()).toHaveLength(0);
});

it('the returning account has had two quiet days, so Today welcomes it back', async () => {
  const http = create({ adapter: new World('returning', SMOKE_DAY, SMOKE_USER).adapter });
  const { days } = (await http.get('/tracking/summary/days', { params: { startDate: '2026-12-12', endDate: '2026-12-13' } })).data.data;
  expect(days.filter((d: { total: number }) => d.total > 0)).toEqual([]);
  expect(loggedAnything((await http.get('/tracking/summary', { params: { date: SMOKE_DAY } })).data.data)).toBe(false);
});
