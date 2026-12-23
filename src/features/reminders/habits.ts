import { outbox } from '@/sync';
import type { ReminderSettings } from './settings';

/** Habits' own times by the ids they have now: one set before a new habit was sent is kept under the id it had then. */
export const habitTimes = (habits: ReminderSettings['habits']): ReminderSettings['habits'] => Object.fromEntries(Object.entries(habits).map(([id, at]) => [outbox.serverIdOf(id), at]));
