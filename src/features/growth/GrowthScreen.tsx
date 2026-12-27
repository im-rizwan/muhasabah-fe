import type { ReactNode } from 'react';
import { TabScreen } from '@/components/layout/TabScreen';
import { SectionTabs } from '@/components/ui/SectionTabs';
import { GROWTH_SECTIONS } from './sections';

export interface GrowthScreenProps {
  section: string;
  onSectionChange: (section: string) => void;
  children?: ReactNode;
}

/**
 * The Growth tab (GR-Study, HL-Health): title-1 "Growth" with the profile
 * button, the section tabs, then the chosen part, space-6 apart. Scrolls
 * beneath the floating tab bar.
 */
export function GrowthScreen({ section, onSectionChange, children }: GrowthScreenProps) {
  return (
    <TabScreen
      title="Growth"
      titleMinHeight
      part={GROWTH_SECTIONS.findIndex((s) => s.id === section)}
      gap={6}
      scrollProps={{ keyboardShouldPersistTaps: 'handled' }}
      switcher={<SectionTabs label="Growth" items={GROWTH_SECTIONS.map(({ id, label }) => ({ id, label }))} value={section} onChange={onSectionChange} />}
    >
      {children}
    </TabScreen>
  );
}
