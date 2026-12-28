import type { OwnItem, OwnList } from '@/api/own';
import type { DaySummary } from '@/api/tracking-summary';
import { toMinutes } from '@/features/prayer-times/time';
import type { Day } from '@/features/shared/dates';
import { fallsOn } from '@/ledger/falls';
import { outbox } from '@/sync';
import { wallClock, type PlanInput, type PlanItem } from './item';
import type { OwnReminder, ReminderSettings } from './settings';
import { BUTTON, DISCREET, fromLists, FROM_LISTS } from './words';

/**
 * Reminders for things in the person's own lists, at times they chose
 * themselves: they come in quiet hours and on excused days too, and go on for
 * someone who hasn't opened the app for a while. Their names are only shown
 * where someone said so, since a lock screen is read by others.
 */

/** A thing as the plan needs it. */
export type RemindedThing = Pick<OwnItem, 'id' | 'name' | 'kind' | 'when' | 'perDay'> & { listId: string };
export interface OwnTap {
  id: string;
  listId: string;
  /** Which of the day's times it is, from 0. */
  nth: number;
}

/** iPhone holds 60 reminders ahead, for prayers too: so many a day at most are from lists. */
const MOST_A_DAY = 12;
const LASTS = 180;
const GONE_AT = 28 * 60;

export const ownKey = (date: Day, id: string, nth: number) => `${date}/own/${id}/${nth}`;

/** What can be reminded of: things for set days, in lists that are in use. */
export const thingsToRemind = (lists: readonly OwnList[] | undefined): RemindedThing[] =>
  (lists ?? []).flatMap((l) => (l.archivedAt ? [] : l.items.filter((i) => i.when && !i.archivedAt).map(({ id, name, kind, when, perDay }) => ({ id, name, kind, when, perDay, listId: l.id }))));

/** Their times by the ids they have now: one set before a new thing was sent is kept under the id it had then. */
export const ownTimes = (own: ReminderSettings['own']): ReminderSettings['own'] => Object.fromEntries(Object.entries(own).map(([id, r]) => [outbox.serverIdOf(id), r]));

/** Logged once, the day's first time is settled; logged twice, the second too. */
export function ownDoneOn(day: Day, summary: Pick<DaySummary, 'own'>): string[] {
  const seen = new Map<string, number>();
  return (summary.own ?? []).map(({ itemId }) => {
    const nth = seen.get(itemId) ?? 0;
    seen.set(itemId, nth + 1);
    return ownKey(day, itemId, nth);
  });
}

export function ownItemsOn(day: Day, input: PlanInput, last: number): PlanItem[] {
  const { settings } = input;
  const at = new Map<string, { thing: RemindedThing; reminder: OwnReminder; nth: number }[]>();
  let count = 0;
  for (const thing of input.own ?? []) {
    const reminder = settings.own[thing.id];
    if (!reminder || !thing.when || !fallsOn(thing.when, day)) continue;
    [...reminder.at].slice(0, thing.perDay).sort().forEach((time, nth) => {
      const key = ownKey(day, thing.id, nth);
      if (count >= MOST_A_DAY || input.done.includes(key) || input.skipped.includes(key)) return;
      count += 1;
      at.set(time, [...(at.get(time) ?? []), { thing, reminder, nth }]);
    });
  }
  return [...at].map(([time, rows]): PlanItem => {
    const minutes = toMinutes(time);
    const named = !settings.discreet && rows.every((r) => r.reminder.named);
    // Done can only log what is done or not, and never something nobody named
    const byPress = named && rows.every((r) => r.thing.kind === 'DONE');
    const open = { id: 'open' as const, title: BUTTON.open };
    const words = named ? { title: rows.length === 1 ? rows[0]!.thing.name : FROM_LISTS, body: fromLists(rows.map((r) => r.thing.name)) } : settings.discreet ? DISCREET : { title: FROM_LISTS, body: rows.length === 1 ? 'It’s time for something you set.' : `It’s time for ${rows.length} things you set.` };
    return {
      id: `${day}/own/${time}`,
      channel: 'own',
      // At a time they chose: where a phone can't hold them all, these stay
      core: true,
      at: wallClock(day, minutes),
      until: wallClock(day, minutes + LASTS),
      gone: wallClock(day, GONE_AT),
      away: [0, last],
      about: rows.map((r) => ownKey(day, r.thing.id, r.nth)),
      ...words,
      actions: byPress ? [rows.length === 1 ? { id: 'done', title: BUTTON.done } : { id: 'alldone', title: BUTTON.allDone }, rows.length === 1 ? { id: 'skip', title: BUTTON.notToday } : open] : [open],
      ...(byPress ? { said: { done: 'Logged', alldone: 'All logged' } } : null),
      ...(rows.length > 1 ? { changed: { title: settings.discreet ? DISCREET.title : FROM_LISTS, body: settings.discreet ? DISCREET.body : 'Some of these are still there for you.', actions: [open] } } : null),
      url: 'muhasabah:///today',
      data: { kind: 'own', date: day, items: rows.map((r) => ({ id: r.thing.id, listId: r.thing.listId, nth: r.nth })) },
    };
  });
}
