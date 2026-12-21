import { usePathname } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Logo } from '@/components/ui/Logo';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { ALL_DESTINATIONS, MAIN_DESTINATIONS, SETTINGS_DESTINATION, destinationFor } from '@/features/web/destinations';
import { connectionSummary } from '@/features/settings/connection';
import { useSyncStatus } from '@/sync';
import { makeStyles, useTheme } from '@/theme';
import { decorativeSvgProps } from '@/utils/a11y';
import { useBreakpoint } from './breakpoints';
import { NavDrawer } from './NavDrawer';
import { useShortcut } from './shortcuts';
import { SideNav } from './SideNav';
import { EASE_STANDARD, transition } from './motion';

/** The id of the region the skip link jumps to. */
export const MAIN_CONTENT_ID = 'main-content';

/**
 * The frame around every signed-in page on the web (guide 1, Web):
 *
 * - From bp-medium: SideNav at sidebar-width beside the content.
 * - Below it: a compact top bar (menu button and the name) over the content,
 *   with the same destinations in a drawer.
 *
 * It wraps the whole signed-in stack, not only the tabs, so Settings, Account
 * and Prayer times keep the menu. A "Skip to content" link comes first for
 * keyboard users, and the content is the page's main landmark.
 */
export function WebShell({ children }: { children: ReactNode }) {
  const styles = useStyles();
  const bp = useBreakpoint();
  const pathname = usePathname();
  const active = destinationFor(pathname);
  const [menuOpen, setMenuOpen] = useState(false);

  // A move to another page closes the drawer, and so does growing past phone width
  useEffect(() => setMenuOpen(false), [pathname]);
  const page = usePageArrival(pathname);
  const [keysOpen, setKeysOpen] = useState(false);
  useShortcut('?', () => setKeysOpen(true));
  useEffect(() => {
    if (bp !== 'compact') setMenuOpen(false);
  }, [bp]);

  const nav = (
    <SideNav
      items={MAIN_DESTINATIONS}
      secondary={[SETTINGS_DESTINATION]}
      value={active}
      pathname={pathname}
      onNavigate={() => setMenuOpen(false)}
      footer={<SyncLine />}
    />
  );

  return (
    <View style={[styles.root, bp === 'compact' ? styles.column : styles.row]}>
      <SkipLink />
      {bp === 'compact' ? (
        <TopBar onMenu={() => setMenuOpen(true)} menuOpen={menuOpen} />
      ) : (
        <View style={styles.rail}>{nav}</View>
      )}
      <View ref={page} style={styles.main} role="main" nativeID={MAIN_CONTENT_ID} tabIndex={-1} aria-label={labelFor(active)}>
        {children}
      </View>
      {bp === 'compact' ? (
        <NavDrawer open={menuOpen} onClose={() => setMenuOpen(false)}>
          {nav}
        </NavDrawer>
      ) : null}
      <ShortcutsSheet visible={keysOpen} onClose={() => setKeysOpen(false)} />
    </View>
  );
}

// C5: the keys the web answers to, shown with ?
const SHORTCUTS: { keys: string; does: string; spoken?: string }[] = [
  { keys: 'L', does: 'Log the prayer that’s due, on Today' },
  { keys: '?', does: 'Show these shortcuts', spoken: 'Question mark' },
  { keys: 'Esc', does: 'Close a dialog or the menu' },
  { keys: 'Tab', does: 'Move between buttons and fields' },
];

function ShortcutsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const styles = useStyles();
  return (
    <Sheet visible={visible} title="Keyboard shortcuts" onClose={onClose} closeButton>
      <View role="list" style={styles.keys}>
        {SHORTCUTS.map((k) => (
          <View key={k.keys} role="listitem" style={styles.keyRow}>
            <View style={styles.keyCap}>
              <Text variant="label" accessibilityLabel={k.spoken}>
                {k.keys}
              </Text>
            </View>
            <Text style={styles.keyText}>{k.does}</Text>
          </View>
        ))}
      </View>
    </Sheet>
  );
}

// Motion, transitions: a page fades in and rises 8px as you arrive (duration-base, ease-standard)
const PAGE_RISE = 8;

/**
 * Plays the page arrival on the content region each time the path changes
 * (not on the first load, where the cards' own entrances run). It animates the
 * DOM node with the Web Animations API, so the pages under it keep their state.
 * Under reduced motion (the app's setting or the browser's) nothing moves.
 */
function usePageArrival(pathname: string) {
  const theme = useTheme();
  const node = useRef<View>(null);
  const seen = useRef(pathname);
  useEffect(() => {
    if (seen.current === pathname) return;
    seen.current = pathname;
    const el = node.current as unknown as HTMLElement | null;
    if (!el || typeof el.animate !== 'function' || theme.reduceMotion) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    el.animate(
      [
        { opacity: 0, transform: `translateY(${PAGE_RISE}px)` },
        { opacity: 1, transform: 'none' },
      ],
      { duration: theme.duration.base, easing: EASE_STANDARD }
    );
  }, [pathname, theme]);
  return node;
}

function labelFor(id: ReturnType<typeof destinationFor>): string | undefined {
  return ALL_DESTINATIONS.find((d) => d.id === id)?.label;
}

/** The quiet sync line at the foot of the menu (SideNav README: "sync and privacy status"). */
function SyncLine() {
  const sync = useSyncStatus();
  return (
    <Text variant="caption" color="inkMuted" role="status" testID="side-nav-sync">
      {connectionSummary(sync)}
    </Text>
  );
}

/** The phone-width top bar: the menu button and the name. */
function TopBar({ onMenu, menuOpen }: { onMenu: () => void; menuOpen: boolean }) {
  const styles = useStyles();
  const theme = useTheme();
  const fade = transition(['background-color'], theme.duration.fast, theme.reduceMotion);
  return (
    <View style={styles.topBar}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open menu"
        aria-expanded={menuOpen}
        aria-haspopup="dialog"
        onPress={onMenu}
        testID="web-menu-button"
        style={(state) => {
          const { pressed, hovered } = state as typeof state & { hovered?: boolean };
          return [styles.menuButton, fade, hovered && styles.menuHover, pressed && styles.menuPressed];
        }}
      >
        <MenuGlyph color={theme.colors.ink} />
      </Pressable>
      <Logo size={24} />
    </View>
  );
}

/** Three lines on the icon set's grid (24, 1.5 stroke, round caps); the set has no menu icon. */
function MenuGlyph({ color }: { color: string }) {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" {...decorativeSvgProps}>
      <Path d="M4 7h16 M4 12h16 M4 17h16" stroke={color} strokeWidth={1.5} strokeLinecap="round" />
    </Svg>
  );
}

/** First in the tab order, visible only while focused. */
function SkipLink() {
  const styles = useStyles();
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      accessibilityRole="link"
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={() => {
        const main = typeof document !== 'undefined' ? document.getElementById(MAIN_CONTENT_ID) : null;
        main?.focus();
      }}
      style={[styles.skip, focused ? styles.skipShown : styles.skipHidden]}
    >
      <Text variant="label" color="onAccent">
        Skip to content
      </Text>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.colors.canvas, minHeight: 0 },
  row: { flexDirection: 'row' },
  column: { flexDirection: 'column' },
  rail: {
    width: t.layout.sidebarWidth,
    borderRightWidth: 1,
    borderRightColor: t.colors.line,
  },
  main: { flex: 1, minWidth: 0, minHeight: 0, outlineStyle: 'none' } as unknown as ViewStyle,
  topBar: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[1],
    paddingHorizontal: t.space[2],
    borderBottomWidth: 1,
    borderBottomColor: t.colors.line,
    backgroundColor: t.colors.canvas,
  },
  menuButton: {
    width: t.size.targetMin,
    height: t.size.targetMin,
    borderRadius: t.radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuHover: { backgroundColor: t.colors.surface },
  menuPressed: { backgroundColor: t.colors.surfaceSunken },
  skip: {
    position: 'absolute',
    top: t.space[2],
    left: t.space[2],
    zIndex: 100,
    paddingHorizontal: t.space[4],
    minHeight: t.size.controlSm,
    justifyContent: 'center',
    borderRadius: t.radius.sm,
    backgroundColor: t.colors.accent,
  },
  skipShown: { opacity: 1 },
  // Off screen, not display:none, so it stays in the tab order
  skipHidden: { opacity: 0, transform: [{ translateY: -200 }] },
  keys: { gap: t.space[3] },
  keyRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[4] },
  keyCap: {
    minWidth: 44,
    paddingHorizontal: t.space[2],
    paddingVertical: t.space[1],
    alignItems: 'center',
    borderRadius: t.radius.xs,
    borderWidth: 1,
    borderColor: t.colors.line,
    backgroundColor: t.colors.surfaceSunken,
  },
  keyText: { flexShrink: 1 },
}));
