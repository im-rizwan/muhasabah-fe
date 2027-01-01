import { shiftDay } from '@/features/shared/dates';
import { localDay } from '@/features/today/date';
import type { PrayerLocation } from '@/api/tracking-prayers';
import type { User } from '@/api/types';
import { outbox } from '@/sync';
import { native } from '../../../modules/reminders';
import { habitReminders } from './habits';
import { ownTimes } from './own';
import { memory, type Basis } from './memory';
import { coveredOn, makePlan, type Place, type PlanInput } from './plan';
import type { ReminderSettings } from './settings';

/** The last plan given to the phone, so the same one isn't set again and again. */
let last = '';

/** Makes the plan and gives it to the phone, with everything already done. */
export async function schedule(user: User, settings: ReminderSettings, basis: Basis, now = new Date()): Promise<void> {
  if (!native) return;
  const since = shiftDay(localDay(now), -1);
  const done = basis.done.filter((key) => key.slice(0, 10) >= since);
  const skipped = memory.skipped(user.id, since);
  const today = basis.today?.date === localDay(now) ? basis.today : null;
  const input: PlanInput = { ...basis, now, owner: user.id, settings: { ...settings, habits: habitReminders(settings.habits), own: ownTimes(settings.own) }, today, done, skipped, excused: (day) => !!basis.excusedDays?.some((e) => e.startDate <= day && (e.endDate === null || e.endDate >= day)) };
  const plan = makePlan(input);
  const settled = [...done, ...skipped, ...coveredOn(localDay(now), input)];
  const key = JSON.stringify([plan.owner, plan.since, plan.items, plan.talk, settled]);
  if (key === last) return;
  await native.setPlan(JSON.stringify(plan), settled);
  last = key;
}

/** The phone forgets every reminder: turned off, or signed out. */
export async function unschedule(): Promise<void> {
  last = '';
  await native?.clear();
}

/** Where the person's times are worked out for. */
export const placeOf = (user: User): PlanInput['place'] => ({ latitude: user.latitude, longitude: user.longitude, timezone: user.timezone });

/** Where they pray, the most used first. One added here that the server hasn't answered for yet waits its turn: an answer needs the id that stays. */
export const placesFrom = (list: readonly PrayerLocation[]): Place[] =>
  list
    .filter((p) => !p.archivedAt && outbox.serverIdOf(p.id) === p.id && !outbox.entries.some((e) => e.creates && e.clientId === p.id))
    .map((p, i) => ({ p, i }))
    .sort((a, b) => (b.p.usageCount ?? 0) - (a.p.usageCount ?? 0) || a.i - b.i)
    .map(({ p }) => ({ id: p.id, name: p.name, ...(p.isDefault !== undefined && { isDefault: p.isDefault }) }));
