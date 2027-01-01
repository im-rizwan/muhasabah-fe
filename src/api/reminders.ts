/**
 * How the person wants to be reminded, on all of their devices (`/reminders`).
 * Answered from their locked records; the reminders themselves are each
 * phone's own (`src/features/reminders`).
 */
import { request } from './client';

export type { SharedReminders } from './schemas';

export const remindersApi = { shared: () => request('GET /reminders') };
export const reminderKeys = { shared: ['reminders', 'shared'] as const };
