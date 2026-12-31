import { z } from 'zod';
import type { SharedReminders } from '@/api/schemas';
import { put } from '../ledger';
import type { PhoneRow, RemindersRecord, RemindRow } from '../record';
import { ok, route, type Route } from './answers';
import * as is from './checks';
import type { Desk } from './desk';

/**
 * How the person wants to be reminded, for all of their devices. Which
 * reminder comes when is each phone's own work (features/reminders); this only
 * keeps what they chose, and which phones do it. What a newer app adds to a
 * choice is kept as it is.
 */
const ME = 'me';
/** More than anyone has, and it all fits in one box. */
const MOST_ROWS = 400;
const MOST_PHONES = 12;

const phoneId = z.string().regex(/^[0-9a-zA-Z-]{8,64}$/, 'Invalid ID format');
const chosen = z.record(z.string(), z.unknown());
const rows = z.array(z.object({ id: is.id, reminder: chosen.nullable() })).max(MOST_ROWS).optional();
const change = z.object({
  how: chosen.optional(),
  habits: rows,
  own: rows,
  /** What isn't named among these any more has no reminder of its own. */
  whole: z.boolean().optional(),
  phone: z.object({ id: phoneId, name: is.text(1, 40), on: z.boolean(), seen: is.day('seen') }).optional(),
  /** Only that phone reminds them from now on. */
  alone: z.boolean().optional(),
});

export function reminderRoutes(desk: Desk): Route[] {
  const { ledger } = desk;
  const record = (): RemindersRecord => ledger.reminders.get(ME) ?? {};
  const view = (): SharedReminders => {
    const { how, things = [], phones = [] } = record();
    const { changed = 0, ...said } = how ?? {};
    const of = (area: 'habit' | 'own') => things.filter((t) => t.dropped === undefined && t[area]).map((t) => ({ id: t.id, reminder: t[area]! }));
    return {
      how: how ? said : null,
      habits: of('habit'),
      own: of('own'),
      changed: Math.max(changed, 0, ...things.map((t) => t.changed)),
      phones: phones.map(({ id, name, on, seen, changed: at }) => ({ id, name, on, seen, changed: at })),
    };
  };
  return [
    route('GET /reminders', {}, () => ok(view())),
    route('PUT /reminders', { body: change }, ({ body }) => {
      const sent = body as z.infer<typeof change>;
      const now = desk.now();
      const was = record();
      const next: RemindersRecord = { ...was };
      if (sent.how) next.how = { ...was.how, ...sent.how, changed: Math.max(now, (was.how?.changed ?? 0) + 1) };

      let things = was.things ?? [];
      const set = (id: string, area: 'habit' | 'own', reminder: Record<string, unknown> | null) => {
        const old = things.find((t) => t.id === id);
        if (!reminder && (!old || old.dropped !== undefined)) return;
        const row: RemindRow = { id, at: old?.at ?? now, changed: now, ...(reminder ? { [area]: reminder } : { dropped: now }) };
        things = put(things, row);
      };
      for (const area of ['habit', 'own'] as const) {
        const said = area === 'habit' ? sent.habits : sent.own;
        for (const { id, reminder } of said ?? []) set(id, area, reminder);
        if (sent.whole && said) for (const t of things) if (t[area] && !said.some((s) => s.id === t.id)) set(t.id, area, null);
      }
      if (things.length) next.things = things;

      let phones = was.phones ?? [];
      if (sent.phone) {
        const old = phones.find((p) => p.id === sent.phone!.id);
        phones = put(phones, { ...sent.phone, at: old?.at ?? now, changed: now } as PhoneRow);
        if (sent.alone) for (const p of phones) if (p.id !== sent.phone.id && p.on) phones = put(phones, { ...p, on: false, changed: now });
        // One that was given away years ago isn't kept for ever
        if (phones.length > MOST_PHONES) phones = [...phones].sort((a, b) => b.changed - a.changed).slice(0, MOST_PHONES);
      }
      if (phones.length) next.phones = phones;
      ledger.reminders.set(ME, next);
      return ok(view());
    }),
  ];
}
