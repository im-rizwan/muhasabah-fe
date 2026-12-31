import type { ReactNode } from 'react';
import { PageScrollContext, usePageScroll } from '@/components/layout/page-scroll';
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
  // The routine is put in order by dragging
  const { page, props } = usePageScroll();
  return (
    <PageScrollContext.Provider value={page}>
      <TabScreen
        title="Plan"
        titleMinHeight
        part={PLAN_SECTIONS.findIndex((s) => s.id === section)}
        gap={6}
        scrollRef={page.ref}
        scrollProps={{ keyboardShouldPersistTaps: 'handled', ...props }}
        switcher={<SectionTabs label="Plan" items={PLAN_SECTIONS.map(({ id, label }) => ({ id, label }))} value={section} onChange={onSectionChange} />}
      >
        {children}
      </TabScreen>
    </PageScrollContext.Provider>
  );
}
