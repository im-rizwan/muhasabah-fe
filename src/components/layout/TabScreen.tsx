import { useRef, type ReactNode, type Ref } from 'react';
import { ScrollView, View, type ScrollViewProps } from 'react-native';
import { Arrive } from '@/components/motion/Arrive';
import { Text } from '@/components/ui/Text';
import { makeStyles } from '@/theme';
import { BackLink } from './BackLink';
import { ProfileButton } from './ProfileButton';
import { useScreenInsets } from './screen-insets';
import { useTabBarInset } from './tab-bar-inset';
import { useWebColumn, type WebColumnWidth } from './web-column';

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
  /**
   * Holds the title row at least a target high (48), as the OP-, QR-, DK-,
   * FC-, GR-, HL- and RH- headers draw it (`min-height: 48px`), so the title
   * sits at the same height on Worship, Growth and Rhythm. TD-Today draws no
   * minimum: its row is as high as title-1 and the profile button (36).
   */
  titleMinHeight?: boolean;
  /** For a page over the tabs that looks like one of them (Growth): a way back above the title, and no room left for the bar. */
  onBack?: () => void;
  /**
   * The part of the tab that is open, as its place in the switcher's row: when
   * it changes, the new part comes in from the side it stands on.
   */
  part?: number;
  /** Sections, `gap` apart. */
  children?: ReactNode;
  scrollProps?: Omit<ScrollViewProps, 'contentContainerStyle' | 'children'>;
  /** For a page with a list that is dragged (page-scroll.ts). */
  scrollRef?: Ref<ScrollView>;
  /** How wide the page runs on the web: `content` for the dashboards (Today, Rhythm), `reading` otherwise. */
  webWidth?: WebColumnWidth;
}

/**
 * The layout of every top-level tab screen (TD-Today, OP-, GR-, RH-): overline
 * and title-1 with the profile button, the tab's switcher if it has one, then
 * sections `gap` apart, scrolling beneath the floating tab bar with room to
 * clear it.
 */
export function TabScreen({ overline, title, hero, accessory, switcher, gap = 8, titleMinHeight = false, onBack, part, children, scrollProps, scrollRef, webWidth = 'reading' }: TabScreenProps) {
  const styles = useStyles();
  const insets = useScreenInsets();
  const tabBar = useTabBarInset();
  const column = useWebColumn(webWidth);
  // Which side the part that is open came from; none for the first one shown
  const place = useRef<{ part?: number; from: -1 | 0 | 1 }>({ part, from: 0 });
  if (part !== undefined && place.current.part !== part) place.current = { part, from: part > (place.current.part ?? part) ? 1 : -1 };
  return (
    <ScrollView
      ref={scrollRef}
      style={styles.scroll}
      {...scrollProps}
      contentContainerStyle={[styles.content, styles[`gap${gap}`], { paddingTop: column.top ?? insets.top, paddingBottom: onBack ? insets.bottom : tabBar.bottom }, column.container]}
    >
      {hero}
      {onBack && !column.wide ? (
        <View style={styles.back}>
          <BackLink onPress={onBack} inset="settings" />
        </View>
      ) : null}
      <View style={[styles.header, hero ? styles.headerUnderHero : null]}>
        {overline ? (
          <Text variant="overline" color="inkMuted">
            {overline}
          </Text>
        ) : null}
        <View style={[styles.titleRow, titleMinHeight ? styles.titleRowTall : null]} testID="tab-screen-title-row">
          <Text variant="title1" accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          {/* From tablet width the side menu holds Settings, so the profile button would repeat it */}
          {accessory ?? (column.wide ? null : <ProfileButton />)}
        </View>
      </View>
      {switcher ? <View style={titleMinHeight ? (gap === 5 ? styles.switcherClose5 : styles.switcherClose) : null}>{switcher}</View> : null}
      {part === undefined ? (
        children
      ) : (
        <Arrive key={part} from={place.current.from} style={styles[`gap${gap}`]}>
          {children}
        </Arrive>
      )}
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
  // Its chevron stands where the title starts, and the title follows close under it
  back: { marginHorizontal: -t.space[2], marginBottom: -t.space[4] },
  // The header tucks up under the Motif (TD-Today: margin-top -space-4)
  headerUnderHero: { marginTop: -t.space[4] },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: t.space[3] },
  // OP-/GR-/RH- headers: at least a target high (see titleMinHeight)
  titleRowTall: { minHeight: t.size.targetMin },
  title: { flex: 1 },
  // The tall title row leaves room of its own under the title, so the switcher moves up to it
  switcherClose: { marginTop: -t.space[3] },
  // Dhikr's blocks sit closer (gap 5): its switcher still lands where the other sections' does
  switcherClose5: { marginTop: t.space[6] - t.space[5] - t.space[3] },
}));
