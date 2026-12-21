import { Link, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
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
}

export interface SideNavProps {
  /** The main destinations, in order. */
  items: readonly SideNavItem[];
  /** Rows set apart at the foot of the list (Settings). */
  secondary?: readonly SideNavItem[];
  /** The id of the destination the current page belongs to. */
  value: string | null;
  /** The address of the page now shown: its own row is the current page, a page inside a row is only part of it. */
  pathname?: string;
  /** Called after a row is chosen (the drawer closes itself with it). */
  onNavigate?: (id: string) => void;
  /** The quiet status line at the very bottom (sync). */
  footer?: ReactNode;
}

/**
 * Persistent navigation on the web from bp-medium (design-system SideNav):
 * the name set in serif, quiet rows, the active row on `surface` with its icon
 * in `accent` and its label at 600. Rows are real links, so they open in a new
 * tab with a middle click and the page announces the current one.
 *
 * Measures from .mh-sidenav: space-6 / space-3 padding, space-6 between the
 * brand, the list and the foot; rows control-md high with space-3 padding,
 * radius-sm, 2px apart.
 */
export function SideNav({ items, secondary, value, pathname, onNavigate, footer }: SideNavProps) {
  const styles = useStyles();
  return (
    <View style={styles.nav} role="navigation" aria-label="Main">
      <View style={styles.brand}>
        <Logo size={28} />
      </View>
      <NavList items={items} value={value} pathname={pathname} onNavigate={onNavigate} />
      <View style={styles.foot}>
        {secondary?.length ? <NavList items={secondary} value={value} pathname={pathname} onNavigate={onNavigate} /> : null}
        {footer ? <View style={styles.status}>{footer}</View> : null}
      </View>
    </View>
  );
}

function NavList({ items, value, pathname, onNavigate }: Pick<SideNavProps, 'items' | 'value' | 'pathname' | 'onNavigate'>) {
  const styles = useStyles();
  return (
    <View style={styles.list} role="list">
      {items.map((item) => (
        <View key={item.id} role="listitem">
          <NavRow item={item} active={item.id === value} exact={pathname === undefined || pathname === item.href} onNavigate={onNavigate} />
        </View>
      ))}
    </View>
  );
}

function NavRow({ item, active, exact, onNavigate }: { item: SideNavItem; active: boolean; exact: boolean; onNavigate?: (id: string) => void }) {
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
        style={StyleSheet.flatten([styles.row, fade, (hovered || active) && styles.rowOn, pressed && styles.rowPressed])}
      >
        <Icon name={item.icon} size={22} color={active ? 'accent' : 'inkMuted'} />
        <Text variant="body" weight={active ? 600 : undefined} numberOfLines={1} style={styles.label}>
          {item.label}
        </Text>
      </Pressable>
    </Link>
  );
}

const useStyles = makeStyles((t) => ({
  nav: {
    flex: 1,
    width: t.layout.sidebarWidth,
    paddingVertical: t.space[6],
    paddingHorizontal: t.space[3],
    gap: t.space[6],
    backgroundColor: t.colors.canvas,
  },
  brand: { paddingHorizontal: t.space[3] },
  list: { gap: 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    minHeight: t.size.controlMd,
    paddingHorizontal: t.space[3],
    borderRadius: t.radius.sm,
  },
  rowOn: { backgroundColor: t.colors.surface },
  rowPressed: { backgroundColor: t.colors.surfaceSunken },
  label: { flexShrink: 1 },
  foot: { marginTop: 'auto', gap: t.space[4] },
  status: { paddingHorizontal: t.space[3] },
}));
