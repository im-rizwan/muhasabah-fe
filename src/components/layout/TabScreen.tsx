import type { ReactNode } from 'react';
import { ScrollView, View, type ScrollViewProps } from 'react-native';
import { Text } from '@/components/ui/Text';
import { makeStyles } from '@/theme';
import { ProfileButton } from './ProfileButton';
import { useScreenInsets } from './screen-insets';
import { useTabBarInset } from './tab-bar-inset';

export interface TabScreenProps {
  /** Small caps line above the title, e.g. the date. */
  overline?: string;
  title: string;
  /** Art above the header (the Motif on Today). */
  hero?: ReactNode;
  /** Replaces the profile button at the end of the title row. */
  accessory?: ReactNode;
  /**
   * The tab's switcher, right under the title: SectionTabs on Worship and
   * Growth, the period SegmentedControl on Rhythm.
   */
  switcher?: ReactNode;
  /**
   * Space between the blocks: space-8 on Today (TD-Today), space-6 on Worship,
   * Growth and Rhythm, space-5 on Dhikr (DK-Start).
   */
  gap?: 5 | 6 | 8;
  /** Sections, `gap` apart. */
  children?: ReactNode;
  scrollProps?: Omit<ScrollViewProps, 'contentContainerStyle' | 'children'>;
}

/**
 * The layout of every top-level tab screen (TD-Today, OP-, GR-, RH-): overline
 * and title-1 with the profile button, the tab's switcher if it has one, then
 * sections `gap` apart, scrolling beneath the floating tab bar with room to
 * clear it.
 */
export function TabScreen({ overline, title, hero, accessory, switcher, gap = 8, children, scrollProps }: TabScreenProps) {
  const styles = useStyles();
  const insets = useScreenInsets();
  const tabBar = useTabBarInset();
  return (
    <ScrollView
      style={styles.scroll}
      {...scrollProps}
      contentContainerStyle={[styles.content, styles[`gap${gap}`], { paddingTop: insets.top, paddingBottom: tabBar.bottom }]}
    >
      {hero}
      <View style={[styles.header, hero ? styles.headerUnderHero : null]}>
        {overline ? (
          <Text variant="overline" color="inkMuted">
            {overline}
          </Text>
        ) : null}
        <View style={styles.titleRow}>
          <Text variant="title1" accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          {accessory ?? <ProfileButton />}
        </View>
      </View>
      {switcher}
      {children}
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  scroll: { flex: 1, backgroundColor: t.colors.canvas },
  content: { paddingHorizontal: t.space[5] },
  gap5: { gap: t.space[5] },
  gap6: { gap: t.space[6] },
  gap8: { gap: t.space[8] },
  header: { gap: t.space[1] },
  // The header tucks up under the Motif (TD-Today: margin-top -space-4)
  headerUnderHero: { marginTop: -t.space[4] },
  // At least a target high, so the title sits at the same height on every tab
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[3], minHeight: t.size.targetMin },
  title: { flex: 1 },
}));
