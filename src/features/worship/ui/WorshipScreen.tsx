import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { ProfileButton } from '@/components/layout/ProfileButton';
import { useScreenInsets } from '@/components/layout/screen-insets';
import { useTabBarInset } from '@/components/layout/tab-bar-inset';
import { SectionTabs, type SectionTabItem } from '@/components/ui/SectionTabs';
import { Text } from '@/components/ui/Text';
import { makeStyles } from '@/theme';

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
  const styles = useStyles();
  const insets = useScreenInsets();
  const tabBar = useTabBarInset();
  return (
    <ScrollView
      style={styles.scroll}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, gap === 5 ? styles.gap5 : styles.gap6, { paddingTop: insets.top, paddingBottom: tabBar.bottom }]}
    >
      <View style={styles.header}>
        <Text variant="title1" accessibilityRole="header" style={styles.title}>
          Worship
        </Text>
        <ProfileButton />
      </View>
      <SectionTabs
        label="Worship"
        items={WORSHIP_SECTIONS}
        value={section}
        onChange={(id) => {
          if (isWorshipSection(id)) onSectionChange(id);
        }}
      />
      {children}
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  scroll: { flex: 1, backgroundColor: t.colors.canvas },
  content: { paddingHorizontal: t.space[5] },
  gap5: { gap: t.space[5] },
  gap6: { gap: t.space[6] },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[3], minHeight: t.size.targetMin },
  title: { flex: 1 },
}));
