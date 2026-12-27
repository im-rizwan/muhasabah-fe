import type { ReactNode } from 'react';
import { TabScreen } from '@/components/layout/TabScreen';
import { SectionTabs } from '@/components/ui/SectionTabs';
import { PLAN_SECTIONS } from './sections';

export interface PlanScreenProps {
  section: string;
  onSectionChange: (section: string) => void;
  children?: ReactNode;
}

/** The Plan tab: what the person has decided to do. Drawn like Growth and Worship. */
export function PlanScreen({ section, onSectionChange, children }: PlanScreenProps) {
  return (
    <TabScreen
      title="Plan"
      titleMinHeight
      part={PLAN_SECTIONS.findIndex((s) => s.id === section)}
      gap={6}
      scrollProps={{ keyboardShouldPersistTaps: 'handled' }}
      switcher={<SectionTabs label="Plan" items={PLAN_SECTIONS.map(({ id, label }) => ({ id, label }))} value={section} onChange={onSectionChange} />}
    >
      {children}
    </TabScreen>
  );
}
