import type { Href } from 'expo-router';
import type { BarListItem } from '@/components/ui/BarList';
import type { IconName } from '@/components/ui/Icon';
import type { RangeInsights } from '@/api/rhythm';
import { formatDuration, formatTotal } from '@/features/growth/shared/format';
import { holdRange, holdSpanLabel } from '@/features/growth/intentions/logic';
import { parseDay } from '@/features/today/date';
import { levelOf as skillLevel } from '@/features/growth/study/skills';
import { SLEEP_WORDS } from '@/features/growth/health/logic';
import { ACTIVITY_WORDS } from '@/features/worship/quran';
import { addDays, eachDay, minDay, monthEnd, monthName, monthStart, rangeWords, weekStart, yearOf, type Day } from './dates';
import { REPORTS, type Filter, type ReportId } from './areas';
import type { Range } from './ranges';
import { isRamadan } from './ranges';
import { dayMap, daysLogged, dayStates, type DayMap } from './shades';

/**
 * What each screen shows, worked out from one range's insights. Pure, so it
 * is memoised by the screens and tested on its own. Only what was logged is
 * counted (decided 15 December): no percentages, streaks or "missed".
 */

/** "2,450" */
export function formatCount(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

const plural = (n: number, one: string, many: string) => `${formatCount(n)} ${n === 1 ? one : many}`;

// ── How a range is named in labels ─────────────────────────────────────────

/** "in December" for a range inside one month; null for any other. */
function inMonth(range: Pick<Range, 'start' | 'end'>): string | null {
  return monthStart(range.start) === monthStart(range.end) && yearOf(range.start) === yearOf(range.end) ? `in ${monthName(range.start)}` : null;
}

/**
 * "this month", "in November", "this week", "that week", "these dates": for
 * the report lists ("Intentions this month") and the skills' "No change
 * logged this month".
 */
export function rangePhrase(range: Pick<Range, 'period' | 'start' | 'end'>, today: Day): string {
  if (range.period === 'week') return range.start <= today && today <= range.end ? 'this week' : 'that week';
  const month = inMonth(range);
  if (month) return monthStart(range.start) === monthStart(today) ? 'this month' : month;
  return 'these dates';
}

/** "Prayers in December" in a month, "Prayers logged" otherwise (RH-Month, RH-Quarter). */
export function totalLabel(what: string, range: Pick<Range, 'start' | 'end'>): string {
  const month = inMonth(range);
  return month ? `${what} ${month}` : `${what} logged`;
}

// ── Words for the API's values ─────────────────────────────────────────────

export const PRAYER_WORDS: Record<string, string> = { FAJR: 'Fajr', ZUHR: 'Dhuhr', ASR: 'Asr', MAGHRIB: 'Maghrib', ISHA: 'Isha', JUMMAH: 'Jumu’ah' };

/** The status words Today uses (decided 15 Dec): Prayed, Prayed later, Made up. MISSED never reaches here; any other keeps its label. */
const STATUS_WORDS: Record<string, string> = { PRAYED_ON_TIME: 'Prayed', PRAYED_LATE: 'Prayed later', QADA: 'Made up' };

/** The built-in places, as RH-Report-prayer says them; a place of the person's own keeps its name. */
const PLACE_WORDS: Record<string, string> = { home: 'At home', masjid: 'At the masjid', work: 'At work' };

export function placeWords(location: { name: string; isDefault: boolean }): string {
  return (location.isDefault && PLACE_WORDS[location.name.toLowerCase()]) || location.name;
}

/**
 * The one rule for "at the masjid", in the reports and the day sheet alike:
 * the built-in Masjid place. A place of the person's own that they named
 * "Masjid" keeps its own name and isn't counted here.
 */
export function isMasjid(location: { name: string; isDefault?: boolean | null } | null | undefined): boolean {
  return !!location && location.isDefault === true && location.name.toLowerCase() === 'masjid';
}

/** Prayers logged at the built-in Masjid. */
export function atMasjid(data: RangeInsights): number {
  return data.prayers.byLocation.filter(isMasjid).reduce((n, l) => n + l.count, 0);
}

/** Night prayers are counted in nights, the rest in days ("Witr 9 nights", "Duha 3 days"). */
const NIGHT_PRAYERS = new Set(['witr', 'tahajjud', 'qiyam', 'qiyam al-layl', 'tarawih']);

export function otherPrayerValue(p: { name: string; days: number }): string {
  return NIGHT_PRAYERS.has(p.name.toLowerCase()) ? plural(p.days, 'night', 'nights') : plural(p.days, 'day', 'days');
}

/** Fitrah: Miswak is daily, so it is counted in days; the rest in times (RH-Report-health). */
export function fitrahValue(p: { name: string; isDefault: boolean; days: number }): string {
  return p.isDefault && p.name.toLowerCase() === 'miswak' ? plural(p.days, 'day', 'days') : plural(p.days, 'time', 'times');
}

// ── The Rhythm screen ──────────────────────────────────────────────────────

export interface LookCloserRow {
  report: ReportId;
  title: string;
  icon: IconName;
  subtitle?: string;
}

const join = (parts: (string | null | false | undefined)[]) => {
  const shown = parts.filter((p): p is string => !!p);
  return shown.length ? shown.join(' · ') : undefined;
};

/** Skills with an entry in the range ("2 skills moved on"). */
export function skillsMoved(data: RangeInsights): number {
  return data.skills.filter((s) => s.entries > 0).length;
}

/** Distinct intentions held in the range. */
export function intentionsHeld(data: RangeInsights): number {
  return new Set(data.intentions.map((h) => h.intentionId)).size;
}

/** RH-Month's "Look closer": each report, with its totals when `withTotals` (a month or less; RH-Quarter shows titles only). */
export function lookCloser(data: RangeInsights | undefined, withTotals: boolean): LookCloserRow[] {
  const ids: ReportId[] = ['prayer', 'quran', 'worship', 'growth', 'health', 'tasks'];
  return ids.map((report) => {
    const row: LookCloserRow = { report, ...REPORTS[report] };
    if (!withTotals || !data) return row;
    switch (report) {
      case 'prayer':
        row.subtitle = join([data.prayers.logged > 0 && `${formatCount(data.prayers.logged)} logged`, atMasjid(data) > 0 && `${formatCount(atMasjid(data))} at the masjid`]);
        break;
      case 'quran':
        row.subtitle = data.quran.days > 0 ? `${plural(data.quran.verses, 'verse', 'verses')} on ${plural(data.quran.days, 'day', 'days')}` : undefined;
        break;
      case 'worship':
        row.subtitle = join([
          data.dhikr.count > 0 && `${formatCount(data.dhikr.count)} dhikr`,
          data.fasting.count > 0 && plural(data.fasting.count, 'fast', 'fasts'),
          data.charity.count > 0 && plural(data.charity.count, 'act of giving', 'acts of giving'),
        ]);
        break;
      case 'growth':
        row.subtitle = join([
          data.study.minutes > 0 && `${formatTotal(data.study.minutes)} studied`,
          skillsMoved(data) > 0 && `${plural(skillsMoved(data), 'skill', 'skills')} moved on`,
        ]);
        break;
      case 'health':
        row.subtitle = join([
          data.health.sleep.nights > 0 && plural(data.health.sleep.nights, 'night', 'nights'),
          data.health.movement.minutes > 0 && `${formatTotal(data.health.movement.minutes)} moved`,
          data.health.sleep.nights === 0 && data.health.movement.minutes === 0 && data.health.days > 0 && `${plural(data.health.days, 'day', 'days')} logged`,
        ]);
        break;
      case 'tasks':
        row.subtitle = join([
          intentionsHeld(data) > 0 && plural(intentionsHeld(data), 'intention held', 'intentions held'),
          data.tasks.done > 0 && plural(data.tasks.done, 'task done', 'tasks done'),
        ]);
        break;
    }
    return row;
  });
}

/** RH-Week's "That week" rows. */
export function weekTotals(data: RangeInsights): { icon: IconName; title: string; value: string }[] {
  return [
    { icon: 'salah', title: 'Prayers logged', value: formatCount(data.prayers.logged) },
    { icon: 'quran', title: 'Days with Quran', value: formatCount(data.quran.days) },
    { icon: 'dhikr', title: 'Days with dhikr', value: formatCount(data.dhikr.days) },
    { icon: 'fasting', title: 'Fasts', value: formatCount(data.fasting.count) },
    { icon: 'charity', title: 'Acts of giving', value: formatCount(data.charity.count) },
    { icon: 'learn', title: 'Study sessions', value: formatCount(data.study.sessions) },
    { icon: 'health', title: 'Days with health logged', value: formatCount(data.health.days) },
    { icon: 'tasks', title: 'Tasks done', value: formatCount(data.tasks.done) },
  ];
}

export interface Stat {
  value: string;
  label: string;
}

/** Days with a logged day in Ramadan (RH-Year). */
export function ramadanDaysLogged(days: DayMap, range: Pick<Range, 'start' | 'through'>, joinDay: Day | null): number {
  return dayStates(range.start, range.through, days, 'all', range.through, joinDay).filter((s) => (s.level ?? 0) > 0 && isRamadan(s.day)).length;
}

/** The two stat cards under the calendar, for everything or one area. */
export function overviewStats(data: RangeInsights, days: DayMap, range: Range, filter: Filter, today: Day, joinDay: Day | null): [Stat, Stat] {
  const logged = daysLogged(dayStates(range.start, range.through, days, filter, today, joinDay));
  switch (filter) {
    case 'prayer':
      return [
        { value: formatCount(data.prayers.logged), label: totalLabel('Prayers', range) },
        { value: formatCount(atMasjid(data)), label: 'At the masjid' },
      ];
    case 'quran':
      return [
        { value: formatCount(data.quran.verses), label: totalLabel('Verses', range) },
        { value: formatCount(data.quran.days), label: 'Days with Quran' },
      ];
    case 'dhikr':
      return [
        { value: formatCount(data.dhikr.count), label: 'Dhikr counted' },
        { value: formatCount(data.dhikr.days), label: 'Days with dhikr' },
      ];
    case 'fasting':
      return [
        { value: formatCount(data.fasting.count), label: 'Fasts' },
        { value: formatCount(data.fasting.byType.length), label: data.fasting.byType.length === 1 ? 'Kind of fast' : 'Kinds of fast' },
      ];
    case 'charity':
      return [
        { value: formatCount(data.charity.count), label: 'Acts of giving' },
        { value: formatCount(logged), label: 'Days logged' },
      ];
    case 'study':
      return [
        { value: formatTotal(data.study.minutes), label: inMonth(range) ? `Studied ${inMonth(range)}` : 'Studied' },
        { value: formatCount(data.study.bySubject.length), label: 'Subjects' },
      ];
    case 'skills':
      return [
        { value: formatCount(skillsMoved(data)), label: 'Skills moved on' },
        { value: formatCount(logged), label: 'Days logged' },
      ];
    case 'health':
      return [
        { value: formatCount(data.health.sleep.nights), label: 'Nights logged' },
        { value: formatTotal(data.health.movement.minutes), label: 'Moved' },
      ];
    case 'tasks':
      return [
        { value: formatCount(data.tasks.done), label: 'Tasks done' },
        { value: formatCount(intentionsHeld(data)), label: 'Intentions held' },
      ];
    default: {
      const ramadan = range.period === 'custom' ? ramadanDaysLogged(days, range, joinDay) : 0;
      return [
        { value: formatCount(logged), label: 'Days logged' },
        ramadan > 0 && range.preset !== 'ramadan'
          ? { value: formatCount(ramadan), label: 'Ramadan days logged' }
          : { value: formatCount(data.prayers.logged), label: totalLabel('Prayers', range) },
      ];
    }
  }
}

/**
 * The line under the totals while entries made on this device aren't in the
 * server's answer yet (PROPOSED). The calendar, and Days logged which is
 * counted from it, show them at once; every other total is the server's and
 * adds them once they're sent (review-m6 note 4).
 */
export function unsentNote(where: 'week' | 'overview', stats: readonly Stat[] = []): string {
  if (where === 'week') return 'Entries still on this device show in the grid now. These counts add them once they’re sent.';
  return stats.some((s) => s.label === 'Days logged')
    ? 'Entries still on this device show on the calendar and in Days logged now. The other totals add them once they’re sent.'
    : 'Entries still on this device show on the calendar now. These totals add them once they’re sent.';
}

/** RH-Filter-prayer's line under the calendar, and the same for each other area (PROPOSED for those). */
export function filterNote(filter: Filter): string {
  if (filter === 'prayer') return 'With prayer chosen, a day gets deeper with how many of the five you logged. The deepest shade means all five.';
  return 'With one area chosen, a day is shaded when you logged something in it.';
}

/** RH-Filter-prayer's single "Look closer" row, and its kin for each area. */
export function filterReportRow(filter: Filter): LookCloserRow {
  switch (filter) {
    case 'prayer':
      return { report: 'prayer', title: 'Prayer report', icon: 'salah', subtitle: 'Each prayer, how and where' };
    case 'quran':
      return { report: 'quran', title: 'Quran report', icon: 'quran', subtitle: 'By week, how and which surahs' };
    case 'dhikr':
    case 'fasting':
    case 'charity':
      return { report: 'worship', title: 'Dhikr, fasts and giving report', icon: filter === 'dhikr' ? 'dhikr' : filter === 'fasting' ? 'fasting' : 'charity', subtitle: 'Each dhikr, fast and act of giving' };
    case 'study':
    case 'skills':
      return { report: 'growth', title: 'Study and skills report', icon: 'learn', subtitle: 'Time by subject, how your skills moved' };
    case 'health':
      return { report: 'health', title: 'Health report', icon: 'health', subtitle: 'Sleep, movement, food and fitrah' };
    default:
      return { report: 'tasks', title: 'Intentions and tasks report', icon: 'tasks', subtitle: 'Intentions held and tasks done' };
  }
}

// ── Reports ────────────────────────────────────────────────────────────────

/** Buckets of a range for "By week" (Sunday to Saturday, cut at the range's ends), or by month for longer ranges. */
export function buckets(start: Day, end: Day, today: Day): { start: Day; end: Day; label: string }[] {
  const out: { start: Day; end: Day; label: string }[] = [];
  const byMonth = eachDay(start, end).length > 7 * 7;
  let from = start;
  while (from <= end) {
    const to = minDay(byMonth ? monthEnd(from) : addDays(weekStart(from), 6), end);
    out.push({ start: from, end: to, label: byMonth ? monthName(from).slice(0, 3) + (yearOf(from) !== yearOf(today) ? ` ${yearOf(from)}` : '') : rangeWords(from, to, today, true) });
    from = addDays(to, 1);
  }
  return out;
}

function sumOver(days: DayMap, b: { start: Day; end: Day }, pick: (d: { quranVerses: number; tasksDone: number }) => number): number {
  let n = 0;
  for (const [day, entry] of days) if (day >= b.start && day <= b.end) n += pick(entry);
  return n;
}

export interface ReportBars {
  title: string;
  overline?: string;
  items: BarListItem[];
}

export interface ReportList {
  title: string;
  footer?: string;
  rows: { key: string; title: string; icon: IconName; value?: string; subtitle?: string; href?: Href }[];
}

export interface Report {
  stats: Stat[];
  /** The first stat on a row of its own (RH-Report-worship). */
  leadStat?: Stat;
  blocks: ({ kind: 'bars' } & ReportBars | { kind: 'list' } & ReportList)[];
  /** The line at the foot (RH-Report-prayer). */
  note?: string;
  /** Nothing logged in this report's areas for the range. */
  empty: boolean;
}

const bars = (title: string, items: BarListItem[], overline?: string) => ({ kind: 'bars' as const, title, overline, items });
const list = (title: string, rows: ReportList['rows'], footer?: string) => ({ kind: 'list' as const, title, rows, footer });

/** Keeps a bar list to seven rows (BarList README), the rest summed as "Other". */
function topBars(items: BarListItem[], display?: (n: number) => string): BarListItem[] {
  if (items.length <= 7) return items;
  const rest = items.slice(6).reduce((n, it) => n + it.value, 0);
  return [...items.slice(0, 6), { label: 'Other', value: rest, display: display ? display(rest) : formatCount(rest) }];
}

/** "Finding my feet to Comfortable · 3 of 8 topics", "Started · Just starting", "No change logged this month". */
export function skillLine(skill: RangeInsights['skills'][number], phrase: string): string {
  const topics = skill.topicsTotal > 0 ? `${skill.topicsCovered} of ${skill.topicsTotal} ${skill.topicsTotal === 1 ? 'topic' : 'topics'}` : null;
  if (skill.entries === 0 || skill.lastProgress === null) return `No change logged ${phrase}`;
  const now = skillLevel(skill.lastProgress).label;
  if (skill.progressBefore === null) return join(['Started', now, topics])!;
  const before = skillLevel(skill.progressBefore).label;
  return join([before === now ? now : `${before} to ${now}`, topics])!;
}

/** "Usually about 6 hours" */
export function typicalSleep(minutes: number | null): string | undefined {
  if (!minutes) return undefined;
  const hours = Math.max(1, Math.round(minutes / 60));
  return `Usually about ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
}

export function buildReport(id: ReportId, data: RangeInsights, range: Pick<Range, 'period' | 'start' | 'end' | 'through'>, today: Day): Report {
  const days = dayMap(data.days);
  const phrase = rangePhrase(range, today);
  switch (id) {
    case 'prayer': {
      const p = data.prayers;
      // A status the app doesn't have words for yet keeps the server's label rather than vanishing
      const statusBars = p.byStatus.filter((s) => s.name !== 'MISSED').map((s) => ({ label: STATUS_WORDS[s.name] ?? s.label, value: s.count }));
      return {
        empty: p.logged === 0 && p.other.length === 0,
        stats: [
          { value: formatCount(p.logged), label: 'Prayers logged' },
          { value: formatCount(atMasjid(data)), label: 'At the masjid' },
        ],
        blocks: [
          ...(p.logged > 0 ? [bars('Each prayer', p.byPrayer.map((x) => ({ label: PRAYER_WORDS[x.name]!, value: x.days })), 'Days logged')] : []),
          ...(statusBars.length ? [bars('How you prayed them', statusBars)] : []),
          ...(p.byLocation.length ? [bars('Where', topBars(p.byLocation.map((l) => ({ label: placeWords(l), value: l.count }))))] : []),
          ...(p.byRating.length
            ? [bars('How present you felt', p.byRating.map((r) => ({ label: String(r.rating), value: r.count })), 'Your own rating, 5 is most present')]
            : []),
          ...(p.other.length ? [list('Other prayers', p.other.map((o) => ({ key: o.id, title: o.name, icon: 'salah' as const, value: otherPrayerValue(o) })))] : []),
        ],
        note: 'This shows what you logged. Days with nothing logged aren’t counted against anything.',
      };
    }
    case 'quran': {
      const q = data.quran;
      const weekly = buckets(range.start, range.through, today);
      const byMonth = weekly.length > 0 && eachDay(range.start, range.through).length > 7 * 7;
      return {
        empty: q.days === 0,
        stats: [
          { value: formatCount(q.verses), label: totalLabel('Verses', range) },
          { value: formatCount(q.days), label: 'Days with Quran' },
        ],
        blocks: [
          ...(q.days > 0
            ? [
                bars(
                  byMonth ? 'By month' : 'By week',
                  weekly.map((b) => {
                    const v = sumOver(days, b, (d) => d.quranVerses);
                    return { label: b.label, value: v, display: plural(v, 'verse', 'verses') };
                  }),
                ),
                bars('How you spent the time', q.byActivity.map((a) => ({ label: ACTIVITY_WORDS[a.name] ?? a.label, value: a.verses })), 'Verses'),
              ]
            : []),
          ...(q.bySurah.length
            ? [list('Surahs you spent time with', q.bySurah.slice(0, 10).map((s) => ({ key: String(s.surahNumber), title: s.surahName, icon: 'quran' as const, value: plural(s.verses, 'verse', 'verses') })))]
            : []),
        ],
      };
    }
    case 'worship': {
      return {
        empty: data.dhikr.count === 0 && data.fasting.count === 0 && data.charity.count === 0,
        leadStat: { value: formatCount(data.dhikr.count), label: 'Dhikr counted' },
        stats: [
          { value: formatCount(data.fasting.count), label: 'Fasts' },
          { value: formatCount(data.charity.count), label: 'Acts of giving' },
        ],
        blocks: [
          ...(data.dhikr.byType.length ? [bars('Dhikr', topBars(data.dhikr.byType.map((t) => ({ label: t.name, value: t.count, display: formatCount(t.count) }))))] : []),
          ...(data.fasting.byType.length ? [list('Fasts', data.fasting.byType.map((t) => ({ key: t.id, title: t.name, icon: 'fasting' as const, value: formatCount(t.count) })))] : []),
          ...(data.charity.byType.length
            ? [list('Giving', data.charity.byType.map((t) => ({ key: t.id, title: t.name, icon: 'charity' as const, value: formatCount(t.count) })), 'Amounts are never asked for or shown.')]
            : []),
        ],
      };
    }
    case 'growth': {
      const st = data.study;
      return {
        empty: st.sessions === 0 && data.skills.every((s) => s.entries === 0),
        stats: [
          { value: formatTotal(st.minutes), label: inMonth(range) ? `Studied ${inMonth(range)}` : 'Studied' },
          { value: formatCount(st.bySubject.length), label: st.bySubject.length === 1 ? 'Subject' : 'Subjects' },
        ],
        blocks: [
          ...(st.bySubject.length ? [bars('Time by subject', topBars(st.bySubject.map((s) => ({ label: s.name, value: s.minutes, display: formatDuration(s.minutes) })), formatDuration))] : []),
          ...(data.skills.length
            ? [
                list(
                  'How your skills moved',
                  // An archived skill has no page to open (it would say it isn't here any more), so it isn't a link
                  data.skills.map((s) => ({ key: s.id, title: s.name, icon: 'learn' as const, subtitle: skillLine(s, phrase), href: s.archived ? undefined : (`/growth/skill/${s.id}` as const) })),
                ),
              ]
            : []),
        ],
      };
    }
    case 'health': {
      const h = data.health;
      return {
        empty: h.days === 0,
        stats: [
          { value: formatCount(h.sleep.nights), label: 'Nights logged' },
          { value: formatTotal(h.movement.minutes), label: 'Moved' },
        ],
        blocks: [
          ...(h.sleep.byQuality.length
            ? [bars('How you slept', h.sleep.byQuality.map((q) => ({ label: SLEEP_WORDS[q.quality - 1] ?? String(q.quality), value: q.nights, display: plural(q.nights, 'night', 'nights') })), typicalSleep(h.sleep.typicalMinutes))]
            : []),
          ...(h.movement.byActivity.length
            ? [bars('How you moved', topBars(h.movement.byActivity.map((a) => ({ label: a.name, value: a.minutes, display: formatTotal(a.minutes) })), formatTotal))]
            : []),
          ...(h.foods.length ? [list('Sunnah foods', h.foods.map((f) => ({ key: f.id, title: f.name, icon: 'health' as const, value: plural(f.days, 'day', 'days') })))] : []),
          ...(h.fitrah.length
            ? [list('Fitrah', h.fitrah.map((f) => ({ key: f.id, title: f.name, icon: 'check' as const, value: fitrahValue(f) })), 'No calories, weight or targets, by design.')]
            : []),
        ],
      };
    }
    case 'tasks':
    default: {
      const weekly = buckets(range.start, range.through, today);
      const byMonth = eachDay(range.start, range.through).length > 7 * 7;
      const now = parseDay(today);
      return {
        empty: data.tasks.done === 0 && data.intentions.length === 0,
        stats: [
          { value: formatCount(intentionsHeld(data)), label: 'Intentions held' },
          { value: formatCount(data.tasks.done), label: 'Tasks done' },
        ],
        blocks: [
          ...(data.intentions.length
            ? [
                list(
                  `Intentions ${phrase}`,
                  data.intentions.map((h) => {
                    const last = holdRange(h).endDate;
                    const ended = last !== null && last < today;
                    const span = holdSpanLabel(h, now);
                    return {
                      key: h.id,
                      title: h.name,
                      icon: 'intention' as const,
                      subtitle: join([span, ended ? 'ended' : h.tasksDone > 0 && plural(h.tasksDone, 'task done', 'tasks done')]),
                      href: `/growth/tasks?intention=${h.intentionId}` as const,
                    };
                  }),
                ),
              ]
            : []),
          // Tasks count once they are done (product rule), so this shows when they were done, not what's still open
          ...(data.tasks.done > 0
            ? [
                bars(
                  `Tasks done ${phrase}`,
                  weekly.map((b) => {
                    const v = sumOver(days, b, (d) => d.tasksDone);
                    return { label: b.label, value: v, display: formatCount(v) };
                  }),
                  byMonth ? 'By month' : 'By week',
                ),
              ]
            : []),
        ],
      };
    }
  }
}

/** The report screen's date line: "1 to 14 December". */
export function reportRangeWords(range: { start: Day; through: Day }, today: Day): string {
  return rangeWords(range.start, range.through, today);
}

