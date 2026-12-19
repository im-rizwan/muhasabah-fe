import type { IconName } from '@/components/ui/Icon';
import type { InsightArea } from '@/api/rhythm';
import type { DaySummary } from '@/api/tracking-summary';
import { formatDuration } from '@/features/growth/shared/format';
import { hijriLabel } from '@/features/shared/hijri';
import { AREAS } from './areas';
import { PRAYER_WORDS, formatCount } from './reports';
import { andList, everythingLevel, orList, SHADE_WORDS, type InsightDay } from './shades';

/**
 * RH-Day: what was logged on one day, area by area, from the day's own
 * lists (GET /tracking/summary?date=). Which areas count comes from the
 * range's insights, so the sheet and the square always agree: a prayer
 * logged as not prayed and a task not yet done count for nothing.
 */

export interface DayRow {
  area: InsightArea;
  icon: IconName;
  title: string;
  subtitle?: string;
}

const FIVE = ['FAJR', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA'] as const;
const slotOf = (name: string) => (name === 'JUMMAH' ? 'ZUHR' : name);

/** "Istighfar · 100, Subhanallah · 33": a name and an amount, grouped by name in the order first logged. */
function grouped<T>(rows: readonly T[], name: (r: T) => string | null | undefined, amount: (r: T) => number, show: (n: number) => string): string | undefined {
  const totals = new Map<string, number>();
  for (const r of rows) {
    const n = name(r);
    if (n) totals.set(n, (totals.get(n) ?? 0) + amount(r));
  }
  return totals.size ? [...totals].map(([n, v]) => `${n} · ${show(v)}`).join(', ') : undefined;
}

/** Names once each, in the order first logged. */
function names<T>(rows: readonly T[], name: (r: T) => string | null | undefined): string | undefined {
  const seen = [...new Set(rows.map(name).filter((n): n is string => !!n))];
  return seen.length ? seen.join(', ') : undefined;
}

function prayerLine(summary: DaySummary, isMissed: (statusId: string) => boolean): string | undefined {
  const logged = summary.dailyPrayers.filter((p) => !(p.prayerStatus?.name === 'MISSED' || isMissed(p.prayerStatusId)));
  const slots = new Set(logged.map((p) => slotOf(p.prayerName)));
  const parts: string[] = [];
  if (slots.size === 5) parts.push('All five');
  else if (slots.size > 0) {
    const jumuah = logged.some((p) => p.prayerName === 'JUMMAH');
    parts.push(andList(FIVE.filter((s) => slots.has(s)).map((s) => (s === 'ZUHR' && jumuah ? PRAYER_WORDS.JUMMAH! : PRAYER_WORDS[s]!))));
  }
  const masjid = logged.filter((p) => p.prayerLocation?.name.toLowerCase() === 'masjid').length;
  if (masjid > 0) parts.push(`${masjid} at the masjid`);
  const others = names(summary.otherPrayers, (o) => o.otherPrayerType?.name);
  if (others) parts.push(others);
  return parts.length ? parts.join(' · ') : undefined;
}

function sleepMinutes(s: DaySummary['sleep'][number]): number {
  return Math.round((Date.parse(s.wakeupTime) - Date.parse(s.bedtime)) / 60_000);
}

function healthLine(summary: DaySummary): string | undefined {
  const parts: string[] = [];
  for (const s of summary.sleep) {
    const mins = sleepMinutes(s);
    if (mins > 0) parts.push(`Sleep ${formatDuration(mins)}`);
  }
  // "Walking 40 min": time moved per activity (reps and distances aren't time)
  const moved = new Map<string, number>();
  for (const f of summary.fitness) {
    const name = f.fitnessActivity?.name;
    if (name && (f.quantityUnit === 'minutes' || !f.quantityUnit)) moved.set(name, (moved.get(name) ?? 0) + f.quantity);
    else if (name && !moved.has(name)) moved.set(name, 0);
  }
  for (const [name, mins] of moved) parts.push(mins > 0 ? `${name} ${formatDuration(mins)}` : name);
  const foods = names(summary.nutrition, (n) => n.nutritionFood?.name);
  if (foods) parts.push(foods);
  const fitrah = names(
    summary.fitrahPractices.flatMap((l) => l.practices ?? []),
    (p) => p.practice?.name,
  );
  if (fitrah) parts.push(fitrah);
  return parts.length ? parts.join(' · ') : undefined;
}

/** The rows of "What you logged", in the areas' order, for the areas the day counts. */
export function dayRows(entry: InsightDay | undefined, summary: DaySummary | undefined, isMissed: (statusId: string) => boolean): DayRow[] {
  if (!entry) return [];
  return AREAS.filter((a) => entry.areas.includes(a.area)).map(({ area, icon, label }) => {
    const row: DayRow = { area, icon, title: label };
    if (!summary) return row;
    switch (area) {
      case 'prayer':
        row.subtitle = prayerLine(summary, isMissed);
        break;
      case 'quran':
        row.subtitle = grouped(summary.quran, (q) => q.surahName, (q) => q.versesCount, (n) => `${formatCount(n)} ${n === 1 ? 'verse' : 'verses'}`);
        break;
      case 'dhikr':
        row.subtitle = grouped(summary.dhikr, (d) => d.dhikrType?.name, (d) => d.count, formatCount);
        break;
      case 'fasting':
        row.title = summary.fasting.length > 1 ? 'Fasts' : 'Fast';
        row.subtitle = names(summary.fasting, (f) => f.fastingType?.name);
        break;
      case 'charity':
        row.subtitle = names(summary.charity, (c) => c.charityType?.name);
        break;
      case 'study':
        row.subtitle = grouped(summary.islamicStudy, (s) => s.subject?.name, (s) => s.durationMins, formatDuration);
        break;
      case 'skills':
        row.subtitle = names(summary.skills, (s) => s.skill?.name);
        break;
      case 'health':
        row.subtitle = healthLine(summary);
        break;
      case 'tasks':
        row.subtitle = `${formatCount(entry.tasksDone)} done`;
        break;
    }
    return row;
  });
}

/** "A full day · 6 areas · 29 Jumada al-Akhirah" */
export function dayCaption(day: string, entry: InsightDay | undefined): string {
  const n = entry?.areas.length ?? 0;
  const word = SHADE_WORDS[everythingLevel(n)];
  return n > 0 ? `${word} · ${n} ${n === 1 ? 'area' : 'areas'} · ${hijriLabel(day)}` : `${word} · ${hijriLabel(day)}`;
}

/** "Nothing logged for Quran, giving or skills that day." */
export function nothingLine(entry: InsightDay | undefined): string | null {
  const missing = AREAS.filter((a) => !entry?.areas.includes(a.area));
  if (missing.length === 0) return null;
  if (missing.length === AREAS.length) return 'Nothing logged that day.';
  return `Nothing logged for ${orList(missing.map((a) => a.lower))} that day.`;
}
