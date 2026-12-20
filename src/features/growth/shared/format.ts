import type { ListItem } from '@/api/growth';
import { dayHeading, today, type Day } from '@/features/shared/dates';

/** "45 min", "1 hr", "1 hr 30 min" (flows/09: shown as '1 hr 30 min'). */
export function formatDuration(mins: number): string {
  const m = Math.max(0, Math.round(mins));
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (h === 0) return `${rest} min`;
  return rest === 0 ? `${h} hr` : `${h} hr ${rest} min`;
}

/**
 * A total on a stat card: "45 min" under an hour, then whole hours ("11 hr",
 * GR-Study and HL-Health), rounded to the nearest hour so the card stays short.
 */
export function formatTotal(mins: number): string {
  if (mins < 60) return `${Math.max(0, Math.round(mins))} min`;
  return `${Math.round(mins / 60)} hr`;
}

/** A group of rows under one day's heading, newest day first. */
export interface DayGroup<T> {
  day: Day;
  title: string;
  items: T[];
}

/** Groups rows by day ("Today", "Saturday 12 December"), newest first, keeping their order within a day. */
export function groupByDay<T>(rows: T[], dayOfRow: (r: T) => Day, now: Date = new Date()): DayGroup<T>[] {
  const groups = new Map<Day, T[]>();
  for (const r of rows) {
    const d = dayOfRow(r);
    const list = groups.get(d);
    if (list) list.push(r);
    else groups.set(d, [r]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([day, items]) => ({ day, title: dayHeading(day, now), items }));
}

/** "Tafsir, today" or "Tafsir, Saturday 12 December" (GR-Study-edit, HL-Move-edit, HL-Food-edit). */
export function editTitle(name: string, day: Day, now: Date = new Date()): string {
  return day === today(now) ? `${name}, today` : `${name}, ${dayHeading(day, now)}`;
}

/**
 * The chips a log sheet shows: the list as it is, plus the item a log being
 * edited uses when it's no longer there (archived), so the chip stays chosen.
 */
export function pickerItems(list: ListItem[] | undefined, current?: Pick<ListItem, 'id' | 'name'> | null): ListItem[] {
  const shown = (list ?? []).filter((t) => !t.archivedAt);
  if (current && current.id && !shown.some((t) => t.id === current.id)) return [...shown, { id: current.id, name: current.name, isDefault: false }];
  return shown;
}
