import { write } from '@/api/endpoint';
import { reminderKeys, type SharedReminders } from '@/api/reminders';
import type { Day } from '@/features/shared/dates';
import { defineOfflineMutation } from '@/sync';

type Row = { id: string; reminder: Record<string, unknown> | null };
export interface ShareVars {
  how?: Record<string, unknown>;
  habits?: Row[];
  own?: Row[];
  whole?: boolean;
  phone?: { id: string; name: string; on: boolean; seen: Day };
  alone?: boolean;
  /** When it was changed, in ms. */
  at: number;
}

/** The same as src/ledger/server/reminders.ts makes of it. */
function changed(old: SharedReminders, v: ShareVars): SharedReminders {
  const rows = (was: SharedReminders['habits'], said: Row[] | undefined) => {
    if (!said) return was;
    const kept = v.whole ? [] : was.filter((r) => !said.some((s) => s.id === r.id));
    return [...kept, ...said.flatMap(({ id, reminder }) => (reminder ? [{ id, reminder }] : []))];
  };
  const phones = v.phone ? [...old.phones.filter((p) => p.id !== v.phone!.id).map((p) => (v.alone && p.on ? { ...p, on: false, changed: v.at } : p)), { ...v.phone, changed: v.at }] : old.phones;
  return { how: v.how ? { ...old.how, ...v.how } : old.how, habits: rows(old.habits, v.habits), own: rows(old.own, v.own), phones, changed: v.how || v.habits || v.own ? Math.max(v.at, old.changed) : old.changed };
}

/** Into their locked records, and from there to their other devices. */
export const shareReminders = defineOfflineMutation<ShareVars, SharedReminders>({
  key: 'reminders.share',
  request: ({ at: _at, ...body }) => write('PUT /reminders', { body }),
  optimistic: [{ queryKey: () => reminderKeys.shared, update: (old, v) => (old === undefined ? undefined : changed(old as SharedReminders, v)) }],
  invalidate: () => [reminderKeys.shared],
});
