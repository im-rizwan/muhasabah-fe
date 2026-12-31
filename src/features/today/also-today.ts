import type { DaySummary } from '@/api/tracking-summary';
import type { IconName } from '@/components/ui/Icon';
import type { LogTarget } from './routes';

export interface AlsoTodayRow {
  id: LogTarget;
  icon: IconName;
  title: string;
  subtitle: string;
}

/** Totals per name, first-seen order: "Istighfar · 100, Tasbih · 33". */
function totals<T>(items: T[], name: (i: T) => string | undefined, n: (i: T) => number): [string, number][] {
  const map = new Map<string, number>();
  for (const i of items) {
    const k = name(i);
    if (k) map.set(k, (map.get(k) ?? 0) + n(i));
  }
  return [...map.entries()];
}

function names<T>(items: T[], name: (i: T) => string | undefined): string {
  return [...new Set(items.map(name).filter((x): x is string => !!x))].join(', ');
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** All the sleep that ended today, a nap with the night: "6 h 45 min", "40 min". */
function sleepLength(sleeps: { bedtime: string; wakeupTime: string }[]): string {
  const mins = sleeps.reduce((sum, s) => sum + Math.max(0, Math.round((Date.parse(s.wakeupTime) - Date.parse(s.bedtime)) / 60_000)), 0);
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/**
 * The "Also today" rows: one per area with something logged today. Quran and
 * Dhikr are worded as TD-Today ("Al-Kahf · 10 verses read", "Istighfar · 100");
 * the others are PROPOSED in the same pattern.
 */
export function alsoTodayRows(day: DaySummary | undefined): AlsoTodayRow[] {
  if (!day) return [];
  const rows: AlsoTodayRow[] = [];
  if (day.quran?.length) {
    const verses = day.quran.reduce((s, q) => s + (q.versesCount ?? 0), 0);
    rows.push({ id: 'quran', icon: 'quran', title: 'Quran', subtitle: `${names(day.quran, (q) => q.surahName)} · ${plural(verses, 'verse', 'verses')} read` });
  }
  if (day.dhikr?.length) {
    const t = totals(day.dhikr, (d) => d.dhikrType?.name, (d) => d.count ?? 0);
    rows.push({ id: 'dhikr', icon: 'dhikr', title: 'Dhikr', subtitle: t.map(([k, v]) => `${k} · ${v}`).join(', ') });
  }
  if (day.otherPrayers?.length) {
    const t = totals(day.otherPrayers, (o) => o.otherPrayerType?.name, (o) => o.rakahs ?? 0);
    rows.push({
      id: 'otherPrayer',
      icon: 'salah',
      title: 'Other prayers',
      subtitle: t.map(([k, v]) => (v ? `${k} · ${plural(v, 'rakah', 'rakahs')}` : k)).join(', '),
    });
  }
  if (day.fasting?.length) rows.push({ id: 'fasting', icon: 'fasting', title: 'Fast', subtitle: names(day.fasting, (f) => f.fastingType?.name) });
  if (day.charity?.length) rows.push({ id: 'charity', icon: 'charity', title: 'Giving', subtitle: names(day.charity, (c) => c.charityType?.name) });
  if (day.islamicStudy?.length) {
    const t = totals(day.islamicStudy, (s) => s.subject?.name, (s) => s.durationMins ?? 0);
    rows.push({ id: 'study', icon: 'learn', title: 'Study', subtitle: t.map(([k, v]) => `${k} · ${v} min`).join(', ') });
  }
  if (day.skills?.length) rows.push({ id: 'skill', icon: 'learn', title: 'Skills', subtitle: names(day.skills, (s) => s.skill?.name) });
  if (day.fitness?.length) {
    const subtitle = day.fitness
      .map((f) => [f.fitnessActivity?.name, f.quantity ? `${f.quantity}${f.quantityUnit ? ` ${f.quantityUnit}` : ''}` : ''].filter(Boolean).join(' · '))
      .join(', ');
    rows.push({ id: 'fitness', icon: 'fitness', title: 'Move', subtitle });
  }
  if (day.nutrition?.length) rows.push({ id: 'food', icon: 'health', title: 'Food', subtitle: names(day.nutrition, (n) => n.nutritionFood?.name) });
  if (day.sleep?.length) {
    rows.push({ id: 'sleep', icon: 'sleep', title: 'Sleep', subtitle: sleepLength(day.sleep) });
  }
  if (day.fitrahPractices?.length) {
    const practices = day.fitrahPractices.flatMap((f) => f.practices ?? []);
    rows.push({ id: 'fitrah', icon: 'check', title: 'Fitrah', subtitle: names(practices, (p) => p.practice?.name) });
  }
  return rows;
}

/** Lists of the day's summary that aren't something logged: what is held, and where habits with a number a week stand. */
const NOT_LOGS = ['intentions', 'weeks'];
/** Anything at all logged today (prayers included): the return banner steps aside then. */
export function loggedAnything(day: DaySummary | undefined): boolean {
  if (!day) return false;
  return Object.entries(day).some(([k, v]) => !NOT_LOGS.includes(k) && Array.isArray(v) && v.length > 0);
}

/** Verses read, over everything logged that day. */
export const versesOf = (day: DaySummary | undefined): number => (day?.quran ?? []).reduce((n, q) => n + (q.versesCount ?? 0), 0);
