import type { QueuedMutation } from '@/sync/types';
import type { DaySummary } from '@/api/tracking-summary';
import { prayersLine } from '../dayDetail';
import { pendingCount, withPending } from '../pending';
import { resolveRange } from '../ranges';
import { areaDetail, areaReportRow, buckets, buildReport, formatCount, isMasjid, placeWords, rangePhrase, skillLine, totalLabel, typicalSleep } from '../reports';
import { everythingLevel, prayerLevel } from '../shades';
import { decemberInsights, emptyInsights } from '../__testutils__/insights';

const today = '2026-12-14';
const december = resolveRange({ period: 'month', offset: 0, custom: null }, today);

describe('shades', () => {
  it('counts areas, never a score: 0, 1–2, 3–4, 5–6, 7+', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 9].map(everythingLevel)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });

  it('prayer deepens with the five; another prayer alone is a light day', () => {
    expect([0, 1, 2, 3, 4, 5].map((n) => prayerLevel(n, false))).toEqual([0, 1, 1, 2, 3, 4]);
    expect(prayerLevel(0, true)).toBe(1);
  });
});

describe('the Rhythm screen’s totals', () => {
  it('says what was done in each area, and nothing for a quiet one', () => {
    const areas = ['prayer', 'quran', 'dhikr', 'fasting', 'charity', 'study', 'skills', 'health', 'tasks'] as const;
    expect(areas.map((a) => areaDetail(decemberInsights(), a))).toEqual([
      '61 prayers · 18 at the masjid',
      '540 verses',
      '2,450 counted',
      '5 fasts',
      '4 acts of giving',
      '11 hr',
      '2 skills moved on',
      '14 nights · 12 hr moved',
      '9 done',
    ]);
    expect(areas.every((a) => areaDetail(emptyInsights(december.start, today), a) === undefined)).toBe(true);
  });

  it('labels follow the range', () => {
    expect(totalLabel('Verses', december)).toBe('Verses in December');
    expect(totalLabel('Verses', { start: '2026-11-20', end: '2026-12-14' })).toBe('Verses logged');
    expect(rangePhrase(december, today)).toBe('this month');
    expect(rangePhrase(resolveRange({ period: 'month', offset: -1, custom: null }, today), today)).toBe('in November');
    expect(rangePhrase(resolveRange({ period: 'week', offset: 0, custom: null }, today), today)).toBe('this week');
    expect(rangePhrase(resolveRange({ period: 'week', offset: -2, custom: null }, today), today)).toBe('that week');
    expect(rangePhrase(resolveRange({ period: 'year', offset: 0, custom: null }, today), today)).toBe('these dates');
    expect(areaReportRow('prayer')).toMatchObject({ title: 'Prayer report', subtitle: 'Each prayer, how and where' });
    expect(formatCount(1234567)).toBe('1,234,567');
  });
});

describe('reports', () => {
  const data = decemberInsights();
  const range = { ...december, end: today };

  it('prayer: each prayer by days, how, where, presence and other prayers; never missed', () => {
    const r = buildReport('prayer', data, range, today);
    expect(r.stats).toEqual([
      { value: '61', label: 'Prayers logged' },
      { value: '18', label: 'At the masjid' },
    ]);
    const [each, how, where, present, other] = r.blocks;
    expect(each).toMatchObject({ kind: 'bars', title: 'Each prayer', overline: 'Days logged' });
    expect(each!.kind === 'bars' && each!.items.map((i) => i.label)).toEqual(['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']);
    expect(how!.kind === 'bars' && how!.items).toEqual([
      { label: 'Prayed', value: 52 },
      { label: 'Prayed later', value: 7 },
      { label: 'Made up', value: 2 },
    ]);
    expect(where!.kind === 'bars' && where!.items.map((i) => i.label)).toEqual(['At home', 'At the masjid', 'At work']);
    expect(present).toMatchObject({ title: 'How present you felt', overline: 'Your own rating, 5 is most present' });
    expect(other!.kind === 'list' && other!.rows.map((x) => `${x.title} ${x.value}`)).toEqual(['Witr 9 nights', 'Duha 3 days', 'Tahajjud 2 nights']);
    expect(r.note).toContain('aren’t counted against anything');
    expect(JSON.stringify(r)).not.toMatch(/missed|%/i);
  });

  it('a status the app has no words for keeps the server’s label', () => {
    const withNew = { ...data, prayers: { ...data.prayers, byStatus: [...data.prayers.byStatus, { name: 'IN_JAMAAH', label: 'In congregation', count: 3 }] } };
    const how = buildReport('prayer', withNew, range, today).blocks[1]!;
    expect(how.kind === 'bars' && how.items.map((i) => i.label)).toEqual(['Prayed', 'Prayed later', 'Made up', 'In congregation']);
  });

  it('a place of the person’s own keeps its name', () => {
    expect(placeWords({ name: 'Masjid', isDefault: true })).toBe('At the masjid');
    expect(placeWords({ name: 'Grandma’s', isDefault: false })).toBe('Grandma’s');
    expect(placeWords({ name: 'Masjid', isDefault: false })).toBe('Masjid');
    expect(isMasjid({ name: 'Masjid', isDefault: true })).toBe(true);
    expect(isMasjid({ name: 'masjid', isDefault: false })).toBe(false);
    expect(isMasjid({ name: 'Masjid' })).toBe(false);
    expect(isMasjid(null)).toBe(false);
  });

  it('Quran: by week, cut at the range’s ends, by activity and surah', () => {
    const r = buildReport('quran', data, range, today);
    expect(r.stats).toEqual([
      { value: '540', label: 'Verses in December' },
      { value: '9', label: 'Days with Quran' },
    ]);
    const [byWeek, how, surahs] = r.blocks;
    expect(byWeek!.kind === 'bars' && byWeek!.items).toEqual([
      { label: '1 to 6 Dec', value: 0, display: '0 verses' },
      { label: '7 to 13 Dec', value: 297, display: '297 verses' },
      { label: '14 Dec', value: 203, display: '203 verses' },
    ]);
    expect(how!.kind === 'bars' && how!.items.map((i) => i.label)).toEqual(['Reading', 'Listening', 'Memorising', 'Revising']);
    expect(surahs!.kind === 'list' && surahs!.rows[0]).toMatchObject({ title: 'Al-Kahf', value: '230 verses' });
  });

  it('long ranges go by month', () => {
    expect(buckets('2026-09-15', '2026-12-14', today).map((b) => b.label)).toEqual(['Sep', 'Oct', 'Nov', 'Dec']);
    expect(buckets('2025-12-20', '2026-02-10', today).map((b) => b.label)).toEqual(['Dec 2025', 'Jan', 'Feb']);
  });

  it('worship: dhikr counted on its own row, then fasts and giving, amounts never shown', () => {
    const r = buildReport('worship', data, range, today);
    expect(r.leadStat).toEqual({ value: '2,450', label: 'Dhikr counted' });
    expect(r.stats.map((s) => s.label)).toEqual(['Fasts', 'Acts of giving']);
    expect(r.blocks.map((b) => b.title)).toEqual(['Dhikr', 'Fasts', 'Giving']);
    expect(r.blocks[2]).toMatchObject({ footer: 'Amounts are never asked for or shown.' });
  });

  it('study and skills: time by subject and how each skill moved', () => {
    const r = buildReport('growth', data, range, today);
    expect(r.stats).toEqual([
      { value: '11 hr', label: 'Studied in December' },
      { value: '4', label: 'Subjects' },
    ]);
    const skills = r.blocks[1]!;
    expect(skills.kind === 'list' && skills.rows.map((x) => x.subtitle)).toEqual([
      'Finding my feet to Comfortable · 3 of 8 topics',
      'Started · Just starting · 1 of 4 topics',
      'No change logged this month',
    ]);
    expect(skills.kind === 'list' && skills.rows.map((x) => x.href)).toEqual(['/growth/skill/ar', undefined, '/growth/skill/ps']);
    expect(r.blocks[0]!.kind === 'bars' && r.blocks[0]!.items[0]).toEqual({ label: 'Fiqh of prayer', value: 210, display: '3 hr 30 min' });
  });

  it('skills: no change in level keeps its word', () => {
    expect(skillLine({ id: 's', name: 'S', archived: false, progressBefore: 50, firstProgress: 55, lastProgress: 50, entries: 2, topicsCovered: 0, topicsTotal: 0 }, 'this month')).toBe('Comfortable');
  });

  it('health: sleep by how rested, movement by time, foods and fitrah', () => {
    const r = buildReport('health', data, range, today);
    expect(r.stats).toEqual([
      { value: '14', label: 'Nights logged' },
      { value: '12 hr', label: 'Moved' },
    ]);
    expect(r.blocks[0]).toMatchObject({ title: 'How you slept', overline: 'Usually about 6 hours' });
    expect(r.blocks[0]!.kind === 'bars' && r.blocks[0]!.items.map((i) => `${i.label} ${i.display}`)).toEqual(['Rested 6 nights', 'Okay 6 nights', 'Unsettled 2 nights']);
    expect(r.blocks[1]!.kind === 'bars' && r.blocks[1]!.items.map((i) => i.display)).toEqual(['7 hr', '4 hr', '1 hr']);
    expect(r.blocks[3]!.kind === 'list' && r.blocks[3]!.rows.map((x) => `${x.title} ${x.value}`)).toEqual(['Miswak 12 days', 'Clipping nails 2 times']);
    expect(r.blocks[3]).toMatchObject({ footer: 'The app counts no calories and sets no targets, by design.' });
    expect(typicalSleep(null)).toBeUndefined();
    expect(typicalSleep(50)).toBe('Usually about 1 hour');
  });

  it('intentions and tasks: holds with their tasks done, and tasks done by week only', () => {
    const r = buildReport('tasks', data, range, today);
    expect(r.stats).toEqual([
      { value: '2', label: 'Intentions held' },
      { value: '9', label: 'Tasks done' },
    ]);
    const holds = r.blocks[0]!;
    expect(holds.title).toBe('Intentions this month');
    expect(holds.kind === 'list' && holds.rows.map((x) => x.subtitle)).toEqual(['This week, 14 to 20 December · 2 tasks done', '1 to 7 December · ended', '1 to 3 December · ended']);
    expect(holds.kind === 'list' && holds.rows[0]!.href).toBe('/plan/tasks?intention=gentle');
    const done = r.blocks[1]!;
    expect(done).toMatchObject({ kind: 'bars', title: 'Tasks done this month', overline: 'By week' });
    expect(done.kind === 'bars' && done.items.map((i) => i.value)).toEqual([0, 3, 0]);
    expect(JSON.stringify(r)).not.toMatch(/To do|Doing/);
  });

  it('an empty range says so in every report', () => {
    const none = emptyInsights(december.start, today);
    for (const id of ['prayer', 'quran', 'worship', 'growth', 'health', 'tasks'] as const) {
      expect(buildReport(id, none, range, today).empty).toBe(true);
    }
  });
});

describe('this device’s unsent logs', () => {
  const entry = (path: string, body: object, method: QueuedMutation['method'] = 'POST', ownerId = 'u1'): QueuedMutation =>
    ({ id: path + JSON.stringify(body), ownerId, kind: 'k', idempotencyKey: 'i', vars: {}, clientId: 'c', method, path, body }) as QueuedMutation;
  const missed = (id: string) => id === 'st-missed';

  it('adds the areas of queued creates in the range, never a prayer not prayed', () => {
    const days = withPending(
      [{ date: '2026-12-10', areas: ['dhikr'], prayers: 0, quranVerses: 0, tasksDone: 0 }],
      [
        entry('/tracking/quran', { date: '2026-12-10', versesCount: 7 }),
        entry('/tracking/prayers/daily', { date: '2026-12-11', prayerName: 'JUMMAH', prayerStatusId: 'st-ok' }),
        entry('/tracking/prayers/daily', { date: '2026-12-11', prayerName: 'ASR', prayerStatusId: 'st-missed' }),
        entry('/tracking/sleep', { date: '2026-12-30' }),
        entry('/tracking/fitness', { date: '2026-12-12' }, 'PUT'),
        entry('/tracking/dhikr', { date: '2026-12-12' }, 'POST', 'someone-else'),
        entry('/customization/dhikr-types', { name: 'x' }),
      ],
      '2026-12-01',
      '2026-12-14',
      missed,
      'u1'
    );
    expect(days).toEqual([
      { date: '2026-12-10', areas: ['quran', 'dhikr'], prayers: 0, quranVerses: 7, tasksDone: 0 },
      { date: '2026-12-11', areas: ['prayer'], prayers: 1, quranVerses: 0, tasksDone: 0 },
    ]);
  });

  it('never counts more than five prayers, nor twice what the server already has', () => {
    const days = withPending(
      [{ date: '2026-12-10', areas: ['prayer'], prayers: 5, quranVerses: 0, tasksDone: 0 }],
      [entry('/tracking/prayers/daily', { date: '2026-12-10', prayerName: 'FAJR', prayerStatusId: 'st-ok' })],
      '2026-12-01',
      '2026-12-14',
      missed,
      'u1'
    );
    expect(days[0]!.prayers).toBe(5);
  });

  it('counts the writes it lays over, so the screen can say the totals don’t hold them yet', () => {
    const queued = [
      entry('/tracking/quran', { date: '2026-12-10', versesCount: 7 }),
      entry('/tracking/prayers/daily', { date: '2026-12-11', prayerName: 'ASR', prayerStatusId: 'st-missed' }),
      entry('/tracking/sleep', { date: '2026-12-30' }),
      entry('/tracking/dhikr', { date: '2026-12-12' }, 'POST', 'someone-else'),
    ];
    expect(pendingCount(queued, '2026-12-01', '2026-12-14', missed, 'u1')).toBe(1);
    expect(pendingCount([], '2026-12-01', '2026-12-14', missed, 'u1')).toBe(0);
  });

  it('returns the same days when nothing queued falls in the range', () => {
    const base = [{ date: '2026-12-10', areas: ['dhikr' as const], prayers: 0, quranVerses: 0, tasksDone: 0 }];
    expect(withPending(base, [], '2026-12-01', '2026-12-14', missed, 'u1')).toBe(base);
  });
});

describe('the prayers of a day too old to change', () => {
  const summary = {
    date: '2025-12-10',
    dailyPrayers: (['FAJR', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA'] as const).map((prayerName, i) => ({
      id: `p${i}`,
      prayerName,
      prayerStatusId: 'st-ok',
      prayerStatus: { id: 'st-ok', name: 'PRAYED_ON_TIME' },
      // Two at the built-in Masjid, one at a place of the person's own named Masjid (not counted, as in the report)
      prayerLocation: i < 2 ? { id: 'm', name: 'Masjid', isDefault: true } : i === 2 ? { id: 'own', name: 'Masjid', isDefault: false } : null,
    })),
  } as unknown as DaySummary;

  it('says all five and how many were at the masjid', () => {
    expect(prayersLine(summary, () => false)).toBe('All five · 2 at the masjid');
  });

  it('names the ones logged when not all five, leaving out one not prayed, and is null with none', () => {
    const some = { ...summary, dailyPrayers: summary.dailyPrayers.slice(0, 3).map((p, i) => (i === 2 ? { ...p, prayerStatus: { id: 'x', name: 'MISSED' as const } } : p)) };
    expect(prayersLine(some, () => false)).toBe('Fajr and Dhuhr · 2 at the masjid');
    expect(prayersLine({ ...summary, dailyPrayers: [] }, () => false)).toBeNull();
  });
});
