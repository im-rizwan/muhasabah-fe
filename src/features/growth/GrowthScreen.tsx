import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { ProfileButton } from '@/components/layout/ProfileButton';
import { useScreenInsets } from '@/components/layout/screen-insets';
import { useTabBarInset } from '@/components/layout/tab-bar-inset';
import { SectionTabs } from '@/components/ui/SectionTabs';
import { Text } from '@/components/ui/Text';
import { makeStyles } from '@/theme';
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
  const styles = useStyles();
  const insets = useScreenInsets();
  const tabBar = useTabBarInset();
  return (
    <ScrollView
      style={styles.scroll}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingTop: insets.top, paddingBottom: tabBar.bottom }]}
    >
      <View style={styles.header}>
        <Text variant="title1" accessibilityRole="header" style={styles.title}>
          Growth
        </Text>
        <ProfileButton />
      </View>
      <SectionTabs label="Growth" items={GROWTH_SECTIONS.map(({ id, label }) => ({ id, label }))} value={section} onChange={onSectionChange} />
      {children}
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  scroll: { flex: 1, backgroundColor: t.colors.canvas },
  content: { paddingHorizontal: t.space[5], gap: t.space[6] },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[3], minHeight: t.size.targetMin },
  title: { flex: 1 },
}));
