import type { ReactNode } from 'react';
import { TabScreen } from '@/components/layout/TabScreen';
import { SectionTabs, type SectionTabItem } from '@/components/ui/SectionTabs';

export type WorshipSection = 'salah' | 'quran' | 'dhikr' | 'fasting' | 'giving';

/** The five parts of Worship (flows/08: "Worship now has five parts"). */
export const WORSHIP_SECTIONS: (SectionTabItem & { id: WorshipSection })[] = [
  { id: 'salah', label: 'Salah' },
  { id: 'quran', label: 'Quran' },
  { id: 'dhikr', label: 'Dhikr' },
  { id: 'fasting', label: 'Fasts' },
  { id: 'giving', label: 'Giving' },
];

export function isWorshipSection(v: unknown): v is WorshipSection {
  return WORSHIP_SECTIONS.some((s) => s.id === v);
}

export interface WorshipScreenProps {
  section: WorshipSection;
  onSectionChange: (section: WorshipSection) => void;
  /** Space between blocks: space-6 on most parts, space-5 on Dhikr (DK-Start). */
  gap?: 5 | 6;
  children?: ReactNode;
}

/**
 * The Worship tab: title-1 "Worship" with the profile button, the section tabs,
 * then the chosen part. Scrolls beneath the floating tab bar.
 */
export function WorshipScreen({ section, onSectionChange, gap = 6, children }: WorshipScreenProps) {
  return (
    <TabScreen
      title="Worship"
      titleMinHeight
      part={WORSHIP_SECTIONS.findIndex((s) => s.id === section)}
      gap={gap}
      scrollProps={{ keyboardShouldPersistTaps: 'handled' }}
      switcher={
        <SectionTabs
          label="Worship"
          items={WORSHIP_SECTIONS}
          value={section}
          onChange={(id) => {
            if (isWorshipSection(id)) onSectionChange(id);
          }}
        />
      }
    >
      {children}
    </TabScreen>
  );
}
