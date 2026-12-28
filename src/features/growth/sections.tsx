import type { ComponentType, ReactNode } from 'react';
import type { Day } from '@/features/shared/dates';
import { OwnHere, OwnSection } from '@/features/own/ui/OwnLists';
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
  /** With `startLogging`: the past day the form is for (`&day=`); today without it. */
  startDay?: Day;
  /** Call once the sheet is open, so going back doesn't open it again. */
  onStarted?: () => void;
  /** The person's own lists that stand in this section. It puts them after what it logs with, before what was logged. */
  own?: ReactNode;
}

export interface GrowthSectionDef {
  /** The `section` search param and the SectionTabs id. */
  id: string;
  label: string;
  Component: ComponentType<GrowthSectionProps>;
}

/** A part, with the person's own lists that stand in it. */
const withOwn = (id: string, label: string, Section: ComponentType<GrowthSectionProps>): GrowthSectionDef => ({
  id,
  label,
  Component: function WithOwn(props) {
    return <Section {...props} own={<OwnHere place={id} />} />;
  },
});

/**
 * The parts of Growth, in tab order: what the person learns and looks after.
 * (What they plan to do is in Plan.) A module adds its part by putting its
 * section component here; the tab, the deep link
 * (`/growth?section=<id>`) and the section tabs all read this list.
 */
export const GROWTH_SECTIONS: GrowthSectionDef[] = [
  withOwn('study', 'Study', StudySection),
  withOwn('skills', 'Skills', SkillsSection),
  withOwn('health', 'Health', HealthSection),
  { id: 'lists', label: 'My lists', Component: OwnSection },
];

export const DEFAULT_GROWTH_SECTION = 'study';

export function growthSection(id: unknown): GrowthSectionDef {
  return GROWTH_SECTIONS.find((s) => s.id === id) ?? GROWTH_SECTIONS.find((s) => s.id === DEFAULT_GROWTH_SECTION)!;
}
