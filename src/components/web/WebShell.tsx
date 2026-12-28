import { router, usePathname } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { ALL_DESTINATIONS, FIND_DESTINATION, MAIN_DESTINATIONS, SETTINGS_DESTINATION, destinationFor } from '@/features/web/destinations';
import { connectionSummary } from '@/features/settings/connection';
import { useSyncStatus } from '@/sync';
import { makeStyles, useTheme } from '@/theme';
import { useBreakpoint } from './breakpoints';
import { useShortcut } from './shortcuts';
import { SideNav } from './SideNav';
import { EASE_STANDARD } from './motion';

/** The id of the region the skip link jumps to. */
export const MAIN_CONTENT_ID = 'main-content';

/**
 * The frame around every signed-in page on the web (guide 1, Web):
 *
 * - From bp-expanded: the side menu, icons with their names beside them.
 * - From bp-medium: the same menu as a slim rail, names under the icons.
 * - Below it (phones): no frame at all. The tabs keep the app's own bottom
 *   bar ((tabs)/_layout.web), one thumb's reach from everything.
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
  const page = usePageArrival(pathname);
  const [keysOpen, setKeysOpen] = useState(false);
  useShortcut('?', () => setKeysOpen(true));
  useShortcut('/', () => router.push(FIND_DESTINATION.href));

  return (
    <View style={styles.root}>
      <SkipLink />
      {bp === 'compact' ? null : (
        <SideNav
          rail={bp === 'medium'}
          items={MAIN_DESTINATIONS}
          secondary={[{ ...FIND_DESTINATION, roomy: true }, SETTINGS_DESTINATION]}
          value={active}
          pathname={pathname}
          footer={<SyncLine />}
        />
      )}
      <View ref={page} style={styles.main} role="main" nativeID={MAIN_CONTENT_ID} tabIndex={-1} aria-label={labelFor(active)}>
        {children}
      </View>
      <ShortcutsSheet visible={keysOpen} onClose={() => setKeysOpen(false)} />
    </View>
  );
}

// C5: the keys the web answers to, shown with ?
const SHORTCUTS: { keys: string; does: string; spoken?: string }[] = [
  { keys: 'L', does: 'Log the prayer that’s due, on Today' },
  { keys: '/', does: 'Find anything in the app', spoken: 'Slash' },
  { keys: '?', does: 'Show these shortcuts', spoken: 'Question mark' },
  { keys: 'Esc', does: 'Close a dialog' },
  { keys: 'Tab', does: 'Move between buttons and fields' },
];

function ShortcutsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const styles = useStyles();
  return (
    <Sheet visible={visible} title="Keyboard shortcuts" onClose={onClose}>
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
  root: { flex: 1, flexDirection: 'row', backgroundColor: t.colors.canvas, minHeight: 0 },
  main: { flex: 1, minWidth: 0, minHeight: 0, outlineStyle: 'none' } as unknown as ViewStyle,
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
