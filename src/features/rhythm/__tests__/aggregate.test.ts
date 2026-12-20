import type { QueuedMutation } from '@/sync/types';
import type { DaySummary } from '@/api/tracking-summary';
import { dayCaption, dayRows, nothingLine } from '../dayDetail';
import { pendingCount, withPending } from '../pending';
import { resolveRange } from '../ranges';
import {
  buckets,
  buildReport,
  filterReportRow,
  formatCount,
  isMasjid,
  lookCloser,
  overviewStats,
  placeWords,
  rangePhrase,
  skillLine,
  totalLabel,
  typicalSleep,
  unsentNote,
  weekTotals,
} from '../reports';
import {
  calendarSummary,
  dayMap,
  daysLogged,
  dayStates,
  describeDay,
  everythingLevel,
  levelOf,
  prayerLevel,
  weekRow,
} from '../shades';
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

  it('shades a day under each filter', () => {
    const day = { date: today, areas: ['prayer', 'quran'] as never, prayers: 4, quranVerses: 10, tasksDone: 0 };
    expect(levelOf(day, 'all')).toBe(1);
    expect(levelOf(day, 'prayer')).toBe(3);
    expect(levelOf(day, 'quran')).toBe(3);
    expect(levelOf(day, 'dhikr')).toBe(0);
    expect(levelOf(undefined, 'all')).toBe(0);
  });

  it('draws days ahead and before the account outlined, and counts only days logged', () => {
    const days = dayMap(decemberInsights().days);
    const states = dayStates(december.start, december.end, days, 'all', today, '2026-12-03');
    expect(states).toHaveLength(31);
    expect(states[0]).toMatchObject({ day: '2026-12-01', level: null, kind: 'before' });
    expect(states[2]).toMatchObject({ day: '2026-12-03', level: 0, kind: 'past' });
    expect(states[14]).toMatchObject({ day: '2026-12-15', level: null, kind: 'ahead' });
    expect(daysLogged(states)).toBe(7);
    expect(calendarSummary('all', 7)).toBe('You logged something on 7 days.');
    expect(calendarSummary('all', 1)).toBe('You logged something on 1 day.');
    expect(calendarSummary('prayer', 13)).toBe('Prayers logged on 13 days.');
    expect(calendarSummary('tasks', 3)).toBe('Tasks done on 3 days.');
    expect(calendarSummary('quran', 2)).toBe('Quran logged on 2 days.');
  });

  it('names each square for screen readers', () => {
    const days = dayMap(decemberInsights().days);
    const states = dayStates(december.start, december.end, days, 'all', today, '2026-12-03');
    expect(describeDay(states[9]!, 'all', days, today)).toBe('Thursday 10 December: a full day');
    expect(describeDay(states[0]!, 'all', days, today)).toBe('Tuesday 1 December: before you joined');
    expect(describeDay(states[20]!, 'all', days, today)).toBe('Monday 21 December: ahead');
    const prayer = dayStates(december.start, december.end, days, 'prayer', today, null);
    expect(describeDay(prayer[5]!, 'prayer', days, today)).toBe('Sunday 6 December, prayer: 4 prayers');
    expect(describeDay(prayer[6]!, 'prayer', days, today)).toBe('Monday 7 December, prayer: nothing logged');
    expect(describeDay(prayer[8]!, 'quran', days, today)).toBe('Wednesday 9 December, Quran: logged');
  });

  it('the week grid’s rows read as RH-Week names them', () => {
    const days = dayMap(decemberInsights().days);
    const week = resolveRange({ period: 'week', offset: -1, custom: null }, today);
    const states = dayStates(week.start, week.end, days, 'all', today, null);
    const all = weekRow(states, 'all', days, today);
    expect(all[0]!.label).toBe('Sunday 6 December, everything: shade 2 of 4');
    expect(all[1]!.label).toBe('Monday 7 December, everything: shade 1 of 4');
    const prayer = weekRow(states, 'prayer', days, today);
    expect(prayer.map((c) => c.level)).toEqual([3, 0, 0, 4, 4, 4, 4]);
    expect(prayer[0]!.label).toBe('Sunday 6 December, Prayer: 4 prayers');
    expect(weekRow(states, 'quran', days, today)[3]!.label).toBe('Wednesday 9 December, Quran: logged');
    expect(weekRow(states, 'quran', days, today)[0]!.label).toBe('Sunday 6 December, Quran: nothing logged');
  });
});

describe('the Rhythm screen’s totals', () => {
  it('Look closer reads as RH-Month in a month, and names only for longer ranges', () => {
    const rows = lookCloser(decemberInsights(), true);
    expect(rows.map((r) => [r.title, r.subtitle])).toEqual([
      ['Prayer', '61 logged · 18 at the masjid'],
      ['Quran', '540 verses on 9 days'],
      ['Dhikr, fasts and giving', '2,450 dhikr · 5 fasts · 4 acts of giving'],
      ['Study and skills', '11 hr studied · 2 skills moved on'],
      ['Health', '14 nights · 12 hr moved'],
      ['Intentions and tasks', '2 intentions held · 9 tasks done'],
    ]);
    expect(lookCloser(decemberInsights(), false).every((r) => r.subtitle === undefined)).toBe(true);
    expect(lookCloser(emptyInsights(december.start, today), true).every((r) => r.subtitle === undefined)).toBe(true);
  });

  it('stats: days logged and prayers in the month; the masjid with prayer chosen; Ramadan days in a year', () => {
    const data = decemberInsights();
    const days = dayMap(data.days);
    expect(overviewStats(data, days, december, 'all', today, null)).toEqual([
      { value: '7', label: 'Days logged' },
      { value: '61', label: 'Prayers in December' },
    ]);
    expect(overviewStats(data, days, december, 'prayer', today, null)).toEqual([
      { value: '61', label: 'Prayers in December' },
      { value: '18', label: 'At the masjid' },
    ]);
    const quarter = resolveRange({ period: 'quarter', offset: 0, custom: null }, today);
    expect(overviewStats(data, days, quarter, 'all', today, null)[1]).toEqual({ value: '61', label: 'Prayers logged' });
    const ramadanDays = dayMap([{ date: '2026-02-25', areas: ['prayer'], prayers: 1, quranVerses: 0, tasksDone: 0 }]);
    const year = resolveRange({ period: 'custom', offset: 0, custom: { preset: 'year', start: '2026-01-01', end: today } }, today);
    expect(overviewStats(data, ramadanDays, year, 'all', today, null)).toEqual([
      { value: '1', label: 'Days logged' },
      { value: '1', label: 'Ramadan days logged' },
    ]);
  });

  it('the week’s list counts what was logged', () => {
    expect(weekTotals(decemberInsights()).map((r) => `${r.title} ${r.value}`)).toEqual([
      'Prayers logged 61',
      'Days with Quran 9',
      'Days with dhikr 4',
      'Fasts 5',
      'Acts of giving 4',
      'Study sessions 3',
      'Days with health logged 6',
      'Tasks done 9',
    ]);
  });

  it('labels follow the range', () => {
    expect(totalLabel('Verses', december)).toBe('Verses in December');
    expect(totalLabel('Verses', { start: '2026-11-20', end: '2026-12-14' })).toBe('Verses logged');
    expect(rangePhrase(december, today)).toBe('this month');
    expect(rangePhrase(resolveRange({ period: 'month', offset: -1, custom: null }, today), today)).toBe('in November');
    expect(rangePhrase(resolveRange({ period: 'week', offset: 0, custom: null }, today), today)).toBe('this week');
    expect(rangePhrase(resolveRange({ period: 'week', offset: -2, custom: null }, today), today)).toBe('that week');
    expect(rangePhrase(resolveRange({ period: 'quarter', offset: 0, custom: null }, today), today)).toBe('these dates');
    expect(filterReportRow('prayer')).toMatchObject({ title: 'Prayer report', subtitle: 'Each prayer, how and where' });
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
      { label: '1 to 5 Dec', value: 0, display: '0 verses' },
      { label: '6 to 12 Dec', value: 297, display: '297 verses' },
      { label: '13 to 14 Dec', value: 203, display: '203 verses' },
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
    expect(r.blocks[3]).toMatchObject({ footer: 'No calories, weight or targets, by design.' });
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
    expect(holds.kind === 'list' && holds.rows[0]!.href).toBe('/growth/tasks?intention=gentle');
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
    expect(unsentNote('overview', [{ value: '3', label: 'Days logged' }])).toMatch(/calendar and in Days logged now\. The other totals add them/);
    expect(unsentNote('overview', [{ value: '3', label: 'Verses in December' }])).toBe('Entries still on this device show on the calendar now. These totals add them once they’re sent.');
    expect(unsentNote('week')).toMatch(/in the grid now/);
  });

  it('returns the same days when nothing queued falls in the range', () => {
    const base = [{ date: '2026-12-10', areas: ['dhikr' as const], prayers: 0, quranVerses: 0, tasksDone: 0 }];
    expect(withPending(base, [], '2026-12-01', '2026-12-14', missed, 'u1')).toBe(base);
  });
});

describe('the day sheet', () => {
  const entry = decemberInsights().days.find((d) => d.date === '2026-12-10')!;
  const summary = {
    date: '2026-12-10',
    dailyPrayers: (['FAJR', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA'] as const).map((prayerName, i) => ({
      id: `p${i}`,
      prayerName,
      prayerStatusId: 'st-ok',
      prayerStatus: { id: 'st-ok', name: 'PRAYED_ON_TIME' },
      // Two at the built-in Masjid, one at a place of the person's own named Masjid (not counted, as in the report)
      prayerLocation: i < 2 ? { id: 'm', name: 'Masjid', isDefault: true } : i === 2 ? { id: 'own', name: 'Masjid', isDefault: false } : null,
      date: '2026-12-10T00:00:00.000Z',
      notes: null,
    })),
    otherPrayers: [],
    quran: [],
    dhikr: [{ id: 'd', count: 100, dhikrType: { id: 'ist', name: 'Istighfar' } }],
    fasting: [{ id: 'f', fastingType: { id: 'mt', name: 'Monday or Thursday' } }],
    charity: [],
    islamicStudy: [{ id: 's', durationMins: 90, subject: { id: 'fiqh', name: 'Fiqh of prayer' } }],
    skills: [],
    fitness: [{ id: 'w', quantity: 40, quantityUnit: 'minutes', fitnessActivity: { id: 'walk', name: 'Walking' } }],
    nutrition: [],
    sleep: [{ id: 'z', bedtime: '2026-12-09T23:10:00.000Z', wakeupTime: '2026-12-10T05:30:00.000Z' }],
    fitrahPractices: [],
    tasks: [{ id: 't', title: 'Call mum' }],
    intentions: [],
  } as unknown as DaySummary;

  it('reads as RH-Day', () => {
    expect(dayRows(entry, summary, () => false).map((r) => [r.title, r.subtitle])).toEqual([
      ['Prayer', 'All five · 2 at the masjid'],
      ['Dhikr', 'Istighfar · 100'],
      ['Fast', 'Monday or Thursday'],
      ['Study', 'Fiqh of prayer · 1 hr 30 min'],
      ['Health', 'Sleep 6 hr 20 min · Walking 40 min'],
      ['Tasks', '1 done'],
    ]);
    expect(dayCaption('2026-12-10', entry)).toMatch(/^A full day · 6 areas · \d+ [A-Z][\w’ -]+$/);
    expect(nothingLine(entry)).toBe('Nothing logged for Quran, giving or skills that day.');
  });

  it('names the prayers logged when not all five, leaving out one not prayed', () => {
    const some = { ...summary, dailyPrayers: summary.dailyPrayers.slice(0, 3).map((p, i) => (i === 2 ? { ...p, prayerStatus: { id: 'x', name: 'MISSED' as const } } : p)) };
    expect(dayRows(entry, some, () => false)[0]!.subtitle).toBe('Fajr and Dhuhr · 2 at the masjid');
  });

  it('shows the areas before the day’s lists arrive, and says when nothing was logged', () => {
    expect(dayRows(entry, undefined, () => false).every((r) => r.subtitle === undefined)).toBe(true);
    expect(dayRows(undefined, summary, () => false)).toEqual([]);
    expect(nothingLine(undefined)).toBe('Nothing logged that day.');
    expect(dayCaption('2026-12-10', undefined)).toMatch(/^Nothing logged · /);
  });
});
