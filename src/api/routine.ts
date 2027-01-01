/**
 * Routine and goals (`/routine/*`): what someone chose to do regularly, what
 * they ticked, and what they're aiming for. Shapes in `schemas.ts`; how a day
 * counts is in `src/features/routine/credit.ts`.
 */
import { request } from './client';

export type {
  FivePrayer,
  Goal,
  GoalKind,
  GoalStep,
  RoutineCalendar,
  RoutineEntry,
  RoutineItem,
  RoutineKind,
  RoutinePart,
  RoutineSpan,
  RoutineSpot,
  RoutineStep,
  RoutineSwitch,
  RoutineUnit,
  RoutineVersion,
  VersionKind,
  ExcusedDays,
} from './schemas';

export const routineApi = {
  /** Every item, the ones taken out included, in the order they show. */
  items: () => request('GET /routine/items'),
  goals: () => request('GET /routine/goals'),
  /** The versions, when each is on, and the excused days. */
  calendar: () => request('GET /routine/calendar'),
};

export const routineKeys = {
  items: ['routine', 'items'] as const,
  goals: ['routine', 'goals'] as const,
  calendar: ['routine', 'calendar'] as const,
};
