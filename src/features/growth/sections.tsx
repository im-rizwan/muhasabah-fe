import type { ComponentType } from 'react';
import { HealthSection } from './health/ui/HealthSection';
import { GoalsSection } from '@/features/routine/ui/GoalsSection';
import { RoutineSection } from '@/features/routine/ui/RoutineSection';
import { IntentionsSection } from './intentions/ui/IntentionsSection';
import { TasksSection } from './intentions/ui/TasksSection';
import { SkillsSection } from './study/ui/SkillsSection';
import { StudySection } from './study/ui/StudySection';

/** What every Growth section gets from the tab. */
export interface GrowthSectionProps {
  /**
   * The `log` search param: open a log sheet straight away when the section is
   * reached from elsewhere (`/growth?section=health&log=sleep`). Each section
   * says which values it takes; anything else is ignored.
   */
  startLogging?: string;
  /** Call once the sheet is open, so going back doesn't open it again. */
  onStarted?: () => void;
}

export interface GrowthSectionDef {
  /** The `section` search param and the SectionTabs id. */
  id: string;
  label: string;
  Component: ComponentType<GrowthSectionProps>;
}

/**
 * The parts of Growth, in tab order: what the person plans to do (Routine,
 * Goals, Tasks, Intentions), then what they learn and look after (Study,
 * Skills, Health). A module adds its part by
 * putting its section component here; the tab, the deep link
 * (`/growth?section=<id>`) and the section tabs all read this list.
 */
export const GROWTH_SECTIONS: GrowthSectionDef[] = [
  { id: 'routine', label: 'Routine', Component: RoutineSection },
  { id: 'goals', label: 'Goals', Component: GoalsSection },
  { id: 'tasks', label: 'Tasks', Component: TasksSection },
  { id: 'intentions', label: 'Intentions', Component: IntentionsSection },
  { id: 'study', label: 'Study', Component: StudySection },
  { id: 'skills', label: 'Skills', Component: SkillsSection },
  { id: 'health', label: 'Health', Component: HealthSection },
];

export const DEFAULT_GROWTH_SECTION = 'routine';

export function growthSection(id: unknown): GrowthSectionDef {
  return GROWTH_SECTIONS.find((s) => s.id === id) ?? GROWTH_SECTIONS.find((s) => s.id === DEFAULT_GROWTH_SECTION)!;
}
