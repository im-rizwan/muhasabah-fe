import type { ComponentType } from 'react';
import { EmptyState } from '@/components/ui/EmptyState';
import { HealthSection } from './health/ui/HealthSection';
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

/** PROPOSED: stands in until the Intentions module (page 11) replaces this entry. */
function IntentionsPlaceholder() {
  return (
    <EmptyState icon="intention" title="Intentions are coming">
      Your intentions and tasks will live here.
    </EmptyState>
  );
}

/**
 * The parts of Growth, in tab order (flows/09: "Growth is the third tab, with
 * four parts: Study, Skills, Health, Intentions"). A module adds its part by
 * putting its section component here; the tab, the deep link
 * (`/growth?section=<id>`) and the section tabs all read this list.
 */
export const GROWTH_SECTIONS: GrowthSectionDef[] = [
  { id: 'study', label: 'Study', Component: StudySection },
  { id: 'skills', label: 'Skills', Component: SkillsSection },
  { id: 'health', label: 'Health', Component: HealthSection },
  { id: 'intentions', label: 'Intentions', Component: IntentionsPlaceholder },
];

export const DEFAULT_GROWTH_SECTION = 'study';

export function growthSection(id: unknown): GrowthSectionDef {
  return GROWTH_SECTIONS.find((s) => s.id === id) ?? GROWTH_SECTIONS.find((s) => s.id === DEFAULT_GROWTH_SECTION)!;
}
