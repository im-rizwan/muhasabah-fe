import { outbox } from '@/sync';
import type { ReminderSettings } from './settings';

/** Habits' reminders by the ids they have now: one set before a new habit was sent is kept under the id it had then. */
export const habitReminders = (habits: ReminderSettings['habits']): ReminderSettings['habits'] => Object.fromEntries(Object.entries(habits).map(([id, one]) => [outbox.serverIdOf(id), one]));
