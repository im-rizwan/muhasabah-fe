/**
 * Growth › Intentions (page 11): intentions, holding them, and tasks.
 *
 * Three things, kept apart in the API and together on screen:
 * - an intention (`/customization/intentions`): a niyyah in the person's own words, no built-ins;
 * - a hold (`/tracking/intentions`): holding one for a range of days;
 * - a task (`/tracking/tasks`): something to do on a day, linked to an intention or not.
 *
 * The answers' shapes are the response contract's (`schemas.ts`), checked
 * against the real backend. Dates come back as date-times at midnight UTC
 * ("2026-12-14T00:00:00.000Z"); the day is the first 10 characters (`dayOf`).
 */
import { request } from './client';
import type { Query } from './contract';

export type { Intention, IntentionHold, Task } from './schemas';
/** A fixed reference row: task statuses (NOT_STARTED, IN_PROGRESS, COMPLETED) and priorities (LOW, MEDIUM, HIGH). */
export type { ReferenceRow as TaskReference } from './schemas';

/** A range of days and a page (the spec's, the same for holds and tasks). */
export type RangeParams = NonNullable<Query<'GET /tracking/tasks'>>;

const archived = (includeArchived: boolean) => (includeArchived ? { includeArchived: 'true' as const } : {});

export const intentionsApi = {
  intentions: (includeArchived = false) => request('GET /customization/intentions', { query: archived(includeArchived) }),
  /** Holds whose range overlaps startDate to endDate (startDate = endDate = today: what's held now). */
  holds: (p: RangeParams) => request('GET /tracking/intentions', { query: p }),
  tasks: (p: RangeParams) => request('GET /tracking/tasks', { query: p }),
  taskStatuses: () => request('GET /reference/task-statuses'),
  taskPriorities: () => request('GET /reference/task-priorities'),
};

/**
 * Query keys. `intentionKeys.list` is under `['customization', …]` like the
 * other lists. The task lists that aren't one day ("Coming up", "Earlier")
 * work their range out when they are read, so their keys stay the same from
 * day to day and a write can update them without knowing the range.
 */
export const intentionKeys = {
  /** Every intention, archived ones included (so an archived one can be brought back). */
  list: ['customization', 'intentions'] as const,
};

export const holdKeys = {
  all: ['intentions'] as const,
  /** Holds whose range includes the day. */
  day: (day: string) => ['intentions', 'holds', 'day', day] as const,
  /** Every hold ever made (how often each intention was held). */
  every: ['intentions', 'holds', 'every'] as const,
};

export const taskKeys = {
  all: ['tasks'] as const,
  day: (day: string) => ['tasks', 'day', day] as const,
  /** Tomorrow to a year ahead, soonest first. */
  ahead: ['tasks', 'ahead'] as const,
  /** The last few days, for what is still to do from them (Today). */
  recent: ['tasks', 'recent'] as const,
  /** A year back to yesterday, newest first. */
  earlier: ['tasks', 'earlier'] as const,
  statuses: ['reference', 'task-statuses'] as const,
  priorities: ['reference', 'task-priorities'] as const,
};
