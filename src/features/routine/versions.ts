import type { Href } from 'expo-router';
import type { ExcusedDays, RoutineCalendar, RoutineItem, RoutineSwitch, RoutineVersion, VersionKind } from '@/api/routine';
import type { IconName } from '@/components/ui/Icon';
import { hijriMonthOf } from '@/features/growth/intentions/logic';
import { hijriFor } from '@/features/shared/hijri';
import { shiftDay, type Day } from '@/features/shared/dates';
import { latestSpan, spanOn } from './credit';
import { planWords } from './logic';
import { EXCUSED_HREF, versionHref } from './routes';
import { shortDay } from './words';

/**
 * Versions of the routine: the same habits at other sizes for a while. Only
 * what is different from the usual one is kept, and the days already past stay
 * as they were counted (src/ledger/calendar.ts).
 */

export interface VersionInfo {
  kind: VersionKind;
  name: string;
  hint: string;
  icon: IconName;
}
export const VERSION_KINDS: readonly VersionInfo[] = [
  { kind: 'RAMADAN', name: 'Ramadan', hint: 'More of some things, less of others, for the month', icon: 'moon' },
  { kind: 'TRAVEL', name: 'Travel', hint: 'What you can keep up away from home', icon: 'globe' },
  { kind: 'HARD', name: 'A hard week', hint: 'The least you’d like to hold on to', icon: 'health' },
  { kind: 'OWN', name: 'One of my own', hint: 'Exams, a new baby, the summer', icon: 'edit' },
];
export const iconOf = (kind: VersionKind): IconName => VERSION_KINDS.find((k) => k.kind === kind)!.icon;

/** The version that is on, with its days. Of two over the same day, the one turned on last: it's first in the list. */
export function versionOn(calendar: RoutineCalendar | undefined, day: Day): { version: RoutineVersion; row: RoutineSwitch } | null {
  const row = calendar?.switches.find((s) => s.startDate <= day && s.endDate >= day);
  const version = row && calendar?.versions.find((v) => v.id === row.versionId);
  return version ? { version, row } : null;
}

/** When a version is on now, or is next: the first of its switches that isn't over. */
export function nextOf(calendar: RoutineCalendar, versionId: string, today: Day): RoutineSwitch | null {
  const on = versionOn(calendar, today);
  if (on?.version.id === versionId) return on.row;
  return calendar.switches.filter((s) => s.versionId === versionId && s.endDate >= today).sort((a, b) => (a.startDate < b.startDate ? -1 : 1))[0] ?? null;
}

/** What the routine is on a day without one of the switches: the name of another version that is on then, or null for the usual. */
export function without(calendar: RoutineCalendar | undefined, row: RoutineSwitch, day: Day): string | null {
  return versionOn(calendar && { ...calendar, switches: calendar.switches.filter((s) => s.id !== row.id) }, day)?.version.name ?? null;
}

/** "On until 8 March", "From 8 February to 9 March", or that it isn't. With another turned on over it: that one's last day. */
export function whenOn(row: RoutineSwitch | null, today: Day, over?: { version: RoutineVersion; row: RoutineSwitch } | null): string {
  if (!row) return 'Not on';
  if (row.startDate <= today && over && over.version.id !== row.versionId) return over.row.endDate < row.endDate ? `Back after ${over.version.name}, on ${shortDay(shiftDay(over.row.endDate, 1), today)}` : `${over.version.name} is on in its place`;
  if (row.startDate <= today) return row.endDate === today ? 'On, today is its last day' : `On until ${shortDay(row.endDate, today)}`;
  return `From ${shortDay(row.startDate, today)} to ${shortDay(row.endDate, today)}`;
}

export type ItemAs = 'SAME' | 'OWN' | 'OUT';
type VersionItem = RoutineVersion['items'][number];
export const itemIn = (version: Pick<RoutineVersion, 'items'>, itemId: string): VersionItem | undefined => version.items.find((i) => i.itemId === itemId);
export function itemAs(version: Pick<RoutineVersion, 'items'>, itemId: string): ItemAs {
  const own = itemIn(version, itemId);
  return !own ? 'SAME' : own.plan ? 'OWN' : 'OUT';
}

/** What a version makes of an item, in the words of its row. */
export function inVersionWords(item: RoutineItem, version: Pick<RoutineVersion, 'items'>): string {
  const own = itemIn(version, item.id);
  if (!own) return planWords(item);
  return own.plan ? planWords(item, own.plan) : 'Left out';
}

/** What it asks today, whichever version is on. */
export const nowWords = (item: RoutineItem, today: Day): string => planWords(item, spanOn(item, today) ?? latestSpan(item));

const RAMADAN = 9;
/** Ramadan in the calculated calendar: this one while it lasts, else the next. */
export function ramadan(today: Day): { startDate: Day; endDate: Day } {
  const h = hijriFor(today);
  // The middle of a month is in it whichever day it began
  let day = shiftDay(today, 15 - h.day);
  for (let i = 0; i < 13 && hijriFor(day).month !== RAMADAN; i += 1) day = shiftDay(hijriMonthOf(day).endDate, 15);
  const { startDate, endDate } = hijriMonthOf(day);
  return { startDate, endDate };
}

/** What is different about today, for the top of the routine on Today: excused days, else the version that is on. */
export function aboutToday(calendar: RoutineCalendar | undefined, day: Day): { icon: IconName; title: string; subtitle: string; href: Href } | null {
  if (excusedOn(calendar, day)) return { icon: 'sleep', title: 'Excused days', subtitle: 'Nothing is asked of you. What you do still counts', href: EXCUSED_HREF };
  const on = versionOn(calendar, day);
  return on && { icon: iconOf(on.version.kind), title: on.version.name, subtitle: whenOn(on.row, day), href: versionHref(on.version.id) };
}

// ── Excused days ──────────────────────────────────────────────────────────────

/** The stretch that covers a day. */
export const excusedOn = (calendar: RoutineCalendar | undefined, day: Day): ExcusedDays | null => calendar?.excused.find((e) => e.startDate <= day && (e.endDate === null || e.endDate >= day)) ?? null;

/** Excused days in a row: on, or what they are for. */
export function excusedWords(calendar: RoutineCalendar, day: string): string {
  const on = excusedOn(calendar, day);
  return on ? `On since ${shortDay(on.startDate, day)}` : 'Not on';
}

/** After so many days on, Today asks once whether they're still wanted. */
export const ASK_AFTER = 10;
export const askStill = (row: ExcusedDays | null, today: Day): boolean => !!row && row.endDate === null && !row.wanted && shiftDay(row.startDate, ASK_AFTER) <= today;
