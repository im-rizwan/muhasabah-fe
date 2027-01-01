import type { Href } from 'expo-router';
import type { ExcusedDays, RoutineCalendar, RoutineItem, RoutineSwitch, RoutineVersion, VersionKind } from '@/api/routine';
import type { IconName } from '@/components/ui/Icon';
import { hijriMonthOf } from '@/features/growth/intentions/logic';
import { hijriFor } from '@/features/shared/hijri';
import { shiftDay, type Day } from '@/features/shared/dates';
import { asksAll } from '@/ledger/calendar';
import { islamicDay } from '@/ledger/islamic';
import { latestSpan } from './credit';
import { sameName } from '@/features/lists/logic';
import { cleanName, planOf, type ItemDraft } from './draft';
import { planWords } from './logic';
import { EXCUSED_HREF } from './routes';
import { shortDay } from './words';

/**
 * The routines beside the main one: skin care, Tahajjud, Ramadan. The main
 * routine is always on, and any number of these with it, each from a day on
 * and up to a day or until it's turned off. They were versions that took the
 * main one's place, and keep that name in the code (src/ledger/record.ts). The
 * days from before are as they were counted then (src/ledger/calendar.ts).
 */

/** Something to call one, to press instead of typing. Ramadan and the ten days come with their own days. */
export interface Idea {
  id: string;
  kind: VersionKind;
  name: string;
  dates?: (today: Day) => { startDate: Day; endDate: Day };
}
export const IDEAS: readonly Idea[] = [
  { id: 'tahajjud', kind: 'OWN', name: 'Tahajjud' },
  { id: 'skin', kind: 'OWN', name: 'Skin care' },
  { id: 'exams', kind: 'OWN', name: 'Exams' },
  { id: 'ramadan', kind: 'RAMADAN', name: 'Ramadan', dates: (today) => ahead(ramadan(today), today) },
  { id: 'hijjah', kind: 'OWN', name: 'Ten days of Dhul Hijjah', dates: (today) => ahead(inIslamicYear(12, 1, 10, today), today) },
];
/** What of them is still to come: a first day gone by can't be chosen any more. */
const ahead = ({ startDate, endDate }: { startDate: Day; endDate: Day }, today: Day) => ({ startDate: startDate > today ? startDate : today, endDate });

const ICONS: Record<VersionKind, IconName> = { RAMADAN: 'moon', TRAVEL: 'globe', HARD: 'health', OWN: 'tasks' };
export const iconOf = (kind: VersionKind): IconName => ICONS[kind];

export interface OtherOn {
  version: RoutineVersion;
  row: RoutineSwitch;
}
const covers = (s: RoutineSwitch, day: Day) => s.startDate <= day && (s.endDate === null || s.endDate >= day);
const byAge = (a: RoutineVersion, b: RoutineVersion) => (a.createdAt !== b.createdAt ? (a.createdAt < b.createdAt ? -1 : 1) : a.id < b.id ? -1 : 1);

/** What is on beside the main routine on a day, the one made first before the others. Before they were on side by side it was one at most, the one turned on last. */
export function othersOn(calendar: RoutineCalendar | undefined, day: Day): OtherOn[] {
  if (!calendar) return [];
  const rows = calendar.switches.filter((s) => covers(s, day));
  const counted = calendar.beside && day < calendar.beside ? rows.slice(0, 1) : rows;
  return [...calendar.versions].sort(byAge).flatMap((version) => {
    const row = nextOf({ ...calendar, switches: counted }, version.id, day);
    return row ? [{ version, row }] : [];
  });
}

/** When one is on now, or is next: of its rows that aren't over the first, and of two on the same day the one that lasts longer (turned on twice, on two devices). */
export function nextOf(calendar: RoutineCalendar, versionId: string, today: Day): RoutineSwitch | null {
  const end = (s: RoutineSwitch) => s.endDate ?? NEVER;
  const from = (s: RoutineSwitch) => (s.startDate > today ? s.startDate : today);
  return calendar.switches.filter((s) => s.versionId === versionId && end(s) >= today).sort((a, b) => (from(a) !== from(b) ? (from(a) < from(b) ? -1 : 1) : end(a) > end(b) ? -1 : 1))[0] ?? null;
}
const NEVER = '9999-12-31';

/** "On", "On until 8 March", "On, today is its last day", "Off", or the days it will be on. */
export function whenOn(row: RoutineSwitch | null, today: Day): string {
  if (!row) return 'Off';
  const { startDate, endDate } = row;
  if (startDate > today) return endDate === null ? `Starts on ${shortDay(startDate, today)}` : startDate === endDate ? `On ${shortDay(startDate, today)}` : `From ${shortDay(startDate, today)} to ${shortDay(endDate, today)}`;
  return endDate === null ? 'On' : endDate === today ? 'On, today is its last day' : `On until ${shortDay(endDate, today)}`;
}

type VersionItem = RoutineVersion['items'][number];
export const itemIn = (version: Pick<RoutineVersion, 'items'>, itemId: string): VersionItem | undefined => version.items.find((i) => i.itemId === itemId);

/** What one asks of an item, in the words of its row. */
export function inVersionWords(item: RoutineItem, version: Pick<RoutineVersion, 'items'>): string {
  const own = itemIn(version, item.id);
  return planWords(item, own?.plan ?? undefined);
}

/** The ones a thing is in while the main routine doesn't have it. None: it's in the main one. */
export const homesOf = (calendar: RoutineCalendar | undefined, item: Pick<RoutineItem, 'id' | 'onlyIn'>): RoutineVersion[] =>
  item.onlyIn && calendar ? [...calendar.versions].sort(byAge).filter((v) => itemIn(v, item.id)?.only) : [];

/** Whether what one asks of a thing of the main routine counts: the main one is always on, so only when it asks for more. */
export const addsTo = (item: RoutineItem, plan: VersionItem['plan']): boolean => !!plan && asksAll(plan, latestSpan(item)) && !asksAll(latestSpan(item), plan);

/**
 * What the person is adding is in their routine already: the same thing, at a
 * size that is part of the other's or has it in it. It joins that one, so it
 * shows once and counts once. Two that only look alike (adhkar in the morning
 * and in the evening) stay two.
 */
export function alreadyThere(draft: ItemDraft, items: readonly RoutineItem[], sizeIn: (item: RoutineItem) => VersionItem['plan'] | undefined): RoutineItem | undefined {
  const plan = planOf(draft);
  return items.find((i) => {
    if (i.archivedAt || i.kind !== draft.kind || (!i.onlyIn && latestSpan(i).endDate !== null)) return false;
    const like = i.kind === 'QURAN' || (sameName(i.name, cleanName(draft.name)) && (draft.newRef || i.refId === draft.refId) && (i.part === draft.part || i.part === 'ANY' || draft.part === 'ANY'));
    const has = (i.onlyIn && sizeIn(i)) || latestSpan(i);
    return like && (asksAll(plan, has) || asksAll(has, plan));
  });
}

/**
 * It had one that took the main routine's place, and now both are on: what it
 * made smaller or left out is there again. Said once, in the first days.
 */
export function broughtBack(calendar: RoutineCalendar | undefined, items: readonly RoutineItem[], today: Day): { from: Day; name: string } | null {
  const from = calendar?.beside;
  if (!from || today < from || today > shiftDay(from, SAID_FOR)) return null;
  const was = calendar.switches.find((s) => s.startDate < from && (s.endDate === null || s.endDate >= from));
  const version = was && calendar.versions.find((v) => v.id === was.versionId);
  const less = version?.items.some((i) => {
    const item = i.only ? undefined : items.find((x) => x.id === i.itemId);
    return !!item && !addsTo(item, i.plan);
  });
  return less ? { from, name: version!.name } : null;
}
const SAID_FOR = 7;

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

/** What is different about today, for the top of the routine on Today: excused days. */
export const aboutToday = (calendar: RoutineCalendar | undefined, day: Day): { icon: IconName; title: string; subtitle: string; href: Href } | null =>
  excusedOn(calendar, day) ? { icon: 'sleep', title: 'Excused days', subtitle: 'Nothing is asked of you. What you do still counts', href: EXCUSED_HREF } : null;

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
