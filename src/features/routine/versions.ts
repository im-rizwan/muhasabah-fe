import type { Href } from 'expo-router';
import type { ExcusedDays, RoutineCalendar, RoutineItem, RoutineSwitch, RoutineVersion, VersionKind } from '@/api/routine';
import type { IconName } from '@/components/ui/Icon';
import { hijriMonthOf } from '@/features/growth/intentions/logic';
import { hijriFor } from '@/features/shared/hijri';
import { shiftDay, type Day } from '@/features/shared/dates';
import { islamicDay } from '@/ledger/islamic';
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
  /** Tells apart the ones of the same kind. */
  id: string;
  kind: VersionKind;
  name: string;
  hint: string;
  icon: IconName;
  /** The days it is suggested for. */
  dates?: (today: Day) => { startDate: Day; endDate: Day };
}
export const VERSION_KINDS: readonly VersionInfo[] = [
  { id: 'ramadan', dates: (today) => ramadan(today), kind: 'RAMADAN', name: 'Ramadan', hint: 'More of some things, less of others, for the month', icon: 'moon' },
  { id: 'hijjah', dates: (today) => inIslamicYear(12, 1, 10, today), kind: 'OWN', name: 'Ten days of Dhul Hijjah', hint: 'The first ten days of the month', icon: 'today' },
  { id: 'travel', kind: 'TRAVEL', name: 'Travel', hint: 'What you can keep up away from home', icon: 'globe' },
  { id: 'hard', kind: 'HARD', name: 'A hard week', hint: 'The least you’d like to hold on to', icon: 'health' },
  { id: 'own', kind: 'OWN', name: 'Something else', hint: 'Exams, a new baby, the summer', icon: 'edit' },
];
const ICONS: Record<VersionKind, IconName> = { RAMADAN: 'moon', TRAVEL: 'globe', HARD: 'health', OWN: 'edit' };
export const iconOf = (kind: VersionKind): IconName => ICONS[kind];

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

/** What the routine is on a day once a version ends: the name of another that is on then, or null for the usual. Turned on twice over the same days (on two devices), it ends as one. */
export function without(calendar: RoutineCalendar | undefined, row: RoutineSwitch, day: Day): string | null {
  const ends = (s: RoutineSwitch) => s.versionId === row.versionId && s.startDate <= row.endDate && s.endDate >= row.startDate;
  return versionOn(calendar && { ...calendar, switches: calendar.switches.filter((s) => !ends(s)) }, day)?.version.name ?? null;
}

/**
 * "On until 8 March", "From 8 February to 9 March", "Back after Travel, on 17
 * February", or that it isn't: the days it really is on, with what was turned
 * on over it.
 */
export function whenOn(calendar: RoutineCalendar, row: RoutineSwitch | null, today: Day): string {
  if (!row) return 'No days chosen';
  const nameOn = (day: Day) => versionOn(calendar, day)?.version.name;
  const isOn = (day: Day) => versionOn(calendar, day)?.version.id === row.versionId;
  const from = row.startDate > today ? row.startDate : today;
  let first = from;
  while (first <= row.endDate && !isOn(first)) first = shiftDay(first, 1);
  if (first > row.endDate) return `${nameOn(from)} ${from > today ? 'will be' : 'is'} on in its place`;
  let last = first;
  while (isOn(shiftDay(last, 1))) last = shiftDay(last, 1);
  const next = nameOn(shiftDay(last, 1));
  const then = next ? `, then ${next}` : '';
  if (first > today) return row.startDate <= today ? `Back after ${nameOn(shiftDay(first, -1))}, on ${shortDay(first, today)}` : `From ${shortDay(first, today)} to ${shortDay(last, today)}`;
  return last === today ? (next ? `On today${then}` : 'On, today is its last day') : `On until ${shortDay(last, today)}${then}`;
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

/** Some days of an Islamic month: these ones while they last, else the next year's. */
export function inIslamicYear(month: number, first: number, last: number, today: Day): { startDate: Day; endDate: Day } {
  let day = today;
  for (let i = 0; i < 800; i += 1, day = shiftDay(day, 1)) {
    const h = islamicDay(day);
    if (h.month === month && h.day >= first && h.day <= last) return { startDate: shiftDay(day, first - h.day), endDate: shiftDay(day, last - h.day) };
  }
  return { startDate: today, endDate: shiftDay(today, last - first) };
}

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
  return on && { icon: iconOf(on.version.kind), title: on.version.name, subtitle: whenOn(calendar!, on.row, day), href: versionHref(on.version.id) };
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
