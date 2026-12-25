import { Link, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Logo } from '@/components/ui/Logo';
import { Text } from '@/components/ui/Text';
import { makeStyles, useTheme } from '@/theme';
import { transition } from './motion';

export interface SideNavItem {
  id: string;
  label: string;
  icon: IconName;
  href: Href;
  /** Left out where the rail has no height to spare (a phone on its side). */
  roomy?: boolean;
}

export interface SideNavProps {
  /** The main destinations, in order. */
  items: readonly SideNavItem[];
  /** Rows set apart at the foot of the list (Find and Settings). */
  secondary?: readonly SideNavItem[];
  /** The id of the destination the current page belongs to. */
  value: string | null;
  /** The address of the page now shown: its own row is the current page, a page inside a row is only part of it. */
  pathname?: string;
  /** Called after a row is chosen (focus moves to the page with it). */
  onNavigate?: (id: string) => void;
  /** The quiet status line at the very bottom (sync). Not shown on the rail. */
  footer?: ReactNode;
  /** The slim menu for tablets: names under the icons, the mark alone at the top. */
  rail?: boolean;
}

/** The rail's width: an icon and its name under it, with room to press. */
export const RAIL_WIDTH = 88;
// Below this the rail's logo and spacing would push Settings off the foot.
const SHORT = 480;

/**
 * Persistent navigation on the web from bp-medium (design-system SideNav):
 * the logo, quiet rows, the active row on `accent-soft` with its icon in
 * `accent` and its label at 600, as the phone's tab bar has it. Rows are real
 * links, so they open in a new tab with a middle click and the page announces
 * the current one.
 */
export function SideNav({ items, secondary, value, pathname, onNavigate, footer, rail = false }: SideNavProps) {
  const styles = useStyles();
  // A phone on its side: the rail gives its logo and air to the five places, so Settings stays in reach
  const short = useWindowDimensions().height < SHORT && rail;
  return (
    <View style={[styles.nav, rail && styles.navRail, short && styles.navShort]} role="navigation" aria-label="Main">
      {short ? null : (
        <View style={rail ? styles.brandRail : styles.brand}>
          <Logo size={28} wordmark={!rail} />
        </View>
      )}
      <NavList items={items} value={value} pathname={pathname} onNavigate={onNavigate} rail={rail} />
      <View style={styles.foot}>
        {secondary?.length ? <NavList items={secondary.filter((i) => !(short && i.roomy))} value={value} pathname={pathname} onNavigate={onNavigate} rail={rail} /> : null}
        {footer && !rail ? <View style={styles.status}>{footer}</View> : null}
      </View>
    </View>
  );
}

function NavList({ items, value, pathname, onNavigate, rail }: Pick<SideNavProps, 'items' | 'value' | 'pathname' | 'onNavigate' | 'rail'>) {
  const styles = useStyles();
  return (
    <View style={styles.list} role="list">
      {items.map((item) => (
        <View key={item.id} role="listitem">
          <NavRow item={item} active={item.id === value} exact={pathname === undefined || pathname === item.href} onNavigate={onNavigate} rail={rail} />
        </View>
      ))}
    </View>
  );
}

function NavRow({ item, active, exact, onNavigate, rail }: { item: SideNavItem; active: boolean; exact: boolean; onNavigate?: (id: string) => void; rail?: boolean }) {
  const styles = useStyles();
  const theme = useTheme();
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  // Hover and press answer in duration-fast (Motion: Response)
  const fade = transition(['background-color'], theme.duration.fast, theme.reduceMotion);
  // Link's asChild takes a plain style, not Pressable's style function, so the states are kept here
  return (
    <Link href={item.href} asChild>
      <Pressable
        aria-current={active ? (exact ? 'page' : 'true') : undefined}
        onPress={() => onNavigate?.(item.id)}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        testID={`side-nav-${item.id}`}
        // One flat object: Link's asChild merges styles by spreading them, which breaks an array
        style={StyleSheet.flatten([styles.row, rail && styles.rowRail, fade, hovered && styles.rowHover, active && styles.rowOn, pressed && styles.rowPressed])}
      >
        <Icon name={item.icon} size={22} color={active ? 'accent' : 'inkMuted'} />
        <Text variant={rail ? 'caption' : 'body'} weight={active ? 600 : undefined} color={active ? 'accentInk' : 'ink'} numberOfLines={1} style={styles.label}>
          {item.label}
        </Text>
      </Pressable>
    </Link>
  );
}

const useStyles = makeStyles((t) => ({
  nav: {
    flexShrink: 0,
    width: t.layout.sidebarWidth,
    paddingVertical: t.space[6],
    paddingHorizontal: t.space[3],
    gap: t.space[6],
    backgroundColor: t.colors.canvas,
    borderRightWidth: 1,
    borderRightColor: t.colors.line,
    ...({ overflowY: 'auto', scrollbarWidth: 'none' } as object),
  },
  navShort: { paddingVertical: t.space[2], gap: t.space[1] },
  navRail: { width: RAIL_WIDTH, paddingHorizontal: t.space[2] },
  brand: { paddingHorizontal: t.space[3] },
  brandRail: { alignItems: 'center' },
  list: { gap: 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    minHeight: t.size.controlMd,
    paddingHorizontal: t.space[3],
    borderRadius: t.radius.sm,
  },
  rowRail: { flexDirection: 'column', justifyContent: 'center', gap: 2, minHeight: 60, paddingHorizontal: t.space[1] },
  rowHover: { backgroundColor: t.colors.surfaceSunken },
  rowOn: { backgroundColor: t.colors.accentSoft },
  rowPressed: { backgroundColor: t.colors.surfaceSunken },
  label: { flexShrink: 1 },
  foot: { marginTop: 'auto', gap: t.space[4] },
  status: { paddingHorizontal: t.space[3] },
}));
