import type { GrowthSectionDef } from '@/features/growth/sections';
import { IntentionsSection } from '@/features/growth/intentions/ui/IntentionsSection';
import { TasksSection } from '@/features/growth/intentions/ui/TasksSection';
import { GoalsSection } from '@/features/routine/ui/GoalsSection';
import { RoutineSection } from '@/features/routine/ui/RoutineSection';

/**
 * The parts of Plan, in tab order: what the person chose for every day, what
 * they have to do on one day, what they are working toward, and why. The tab,
 * the link (`/plan?section=<id>`) and the section tabs all read this list.
 * Four, so the row fits the narrowest phone without scrolling.
 */
export const PLAN_SECTIONS: GrowthSectionDef[] = [
  { id: 'routine', label: 'Routine', Component: RoutineSection },
  { id: 'tasks', label: 'Tasks', Component: TasksSection },
  { id: 'goals', label: 'Goals', Component: GoalsSection },
  { id: 'intentions', label: 'Intentions', Component: IntentionsSection },
];

export const isPlanSection = (id: unknown): id is string => PLAN_SECTIONS.some((s) => s.id === id);

export function planSection(id: unknown): GrowthSectionDef {
  return PLAN_SECTIONS.find((s) => s.id === id) ?? PLAN_SECTIONS[0]!;
}
