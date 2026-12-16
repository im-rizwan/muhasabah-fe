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
  /** Sections, space-8 apart. */
  children?: ReactNode;
  scrollProps?: Omit<ScrollViewProps, 'contentContainerStyle' | 'children'>;
}

/**
 * The layout of a top-level tab screen (TD-Today): overline and title-1 with
 * the profile button, then sections space-8 apart, scrolling beneath the
 * floating tab bar with room to clear it.
 */
export function TabScreen({ overline, title, hero, accessory, children, scrollProps }: TabScreenProps) {
  const styles = useStyles();
  const insets = useScreenInsets();
  const tabBar = useTabBarInset();
  return (
    <ScrollView
      style={styles.scroll}
      {...scrollProps}
      contentContainerStyle={[styles.content, { paddingTop: insets.top, paddingBottom: tabBar.bottom }]}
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
      {children}
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  scroll: { flex: 1, backgroundColor: t.colors.canvas },
  content: { paddingHorizontal: t.space[5], gap: t.space[8] },
  header: { gap: t.space[1] },
  // The header tucks up under the Motif (TD-Today: margin-top -space-4)
  headerUnderHero: { marginTop: -t.space[4] },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[3] },
  title: { flex: 1 },
}));
