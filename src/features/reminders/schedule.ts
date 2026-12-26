import { shiftDay } from '@/features/shared/dates';
import { localDay } from '@/features/today/date';
import type { User } from '@/api/types';
import { native } from '../../../modules/reminders';
import { habitTimes } from './habits';
import { ownTimes } from './own';
import { memory, type Basis } from './memory';
import { makePlan, type PlanInput } from './plan';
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
  const plan = makePlan({ ...basis, now, owner: user.id, settings: { ...settings, habits: habitTimes(settings.habits), own: ownTimes(settings.own) }, today, done, skipped, excused: (day) => !!basis.excusedDays?.some((e) => e.startDate <= day && (e.endDate === null || e.endDate >= day)) });
  const settled = [...done, ...skipped];
  const key = JSON.stringify([plan.owner, plan.since, plan.items, settled]);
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
