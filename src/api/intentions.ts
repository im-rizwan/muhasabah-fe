/**
 * Growth › Intentions (page 11): intentions, holding them, and tasks.
 *
 * Three things, kept apart in the API and together on screen:
 * - an intention (`/customization/intentions`): a niyyah in the person's own words, no built-ins;
 * - a hold (`/tracking/intentions`): holding one for a range of days;
 * - a task (`/tracking/tasks`): something to do on a day, linked to an intention or not.
 *
 * Shapes are taken from the backend source (track-your-life/src/modules), since
 * the generated schema has no response models for these. Dates come back as
 * date-times at midnight UTC ("2026-12-14T00:00:00.000Z"); the day is the first
 * 10 characters (`dayOf`).
 */
import { api } from './client';
import type { Paginated } from './types';

export interface Intention {
  id: string;
  name: string;
  /** Set when archived: left out of the pickers, kept on its tasks and holds. */
  archivedAt?: string | null;
  /** Tasks and holds that use it, together. */
  usageCount?: number;
}

/** Holding an intention for a range of days (an IntentionLog). */
export interface IntentionHold {
  id: string;
  intentionId: string;
  intention?: Intention | null;
  /** The first day held; null: only its log date. */
  startDate: string | null;
  /** The last day held; null with a startDate: until it's changed. */
  endDate: string | null;
  /** The day the hold was made. */
  date: string;
  notes?: string | null;
}

/** A fixed reference row: task statuses and priorities. */
export interface TaskReference {
  id: string;
  /** NOT_STARTED, IN_PROGRESS, COMPLETED; LOW, MEDIUM, HIGH. */
  name: string;
  label: string;
  sortOrder: number;
}

export interface Task {
  id: string;
  title: string;
  /** The day it's planned for: a year back to a year ahead. */
  date: string;
  intentionId: string | null;
  intention?: Intention | null;
  taskPriorityId: string | null;
  taskPriority?: TaskReference | null;
  taskStatusId: string | null;
  taskStatus?: TaskReference | null;
  notes?: string | null;
}

export interface RangeParams {
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
}

export const INTENTIONS_PATH = '/customization/intentions';
export const HOLDS_PATH = '/tracking/intentions';
export const TASKS_PATH = '/tracking/tasks';

export const intentionPath = (id?: string) => (id ? `${INTENTIONS_PATH}/${id}` : INTENTIONS_PATH);

export const intentionsApi = {
  intentions: (includeArchived = false) => api.get<Intention[]>(INTENTIONS_PATH, includeArchived ? { params: { includeArchived: true } } : undefined),
  /** Holds whose range overlaps startDate to endDate (startDate = endDate = today: what's held now). */
  holds: (p: RangeParams) => api.get<Paginated<IntentionHold>>(HOLDS_PATH, { params: p }),
  tasks: (p: RangeParams) => api.get<Paginated<Task>>(TASKS_PATH, { params: p }),
  taskStatuses: () => api.get<TaskReference[]>('/reference/task-statuses'),
  taskPriorities: () => api.get<TaskReference[]>('/reference/task-priorities'),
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
  /** A year back to yesterday, newest first. */
  earlier: ['tasks', 'earlier'] as const,
  statuses: ['reference', 'task-statuses'] as const,
  priorities: ['reference', 'task-priorities'] as const,
};
