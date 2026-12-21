import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { useBreakpoint } from '@/components/web/breakpoints';
import { useFocusTrap, useScrollLock } from '@/components/web/focus';
import { EASE_EXIT, EASE_STANDARD } from '@/components/web/motion';
import { makeStyles, useTheme } from '@/theme';
import { IconButton } from './IconButton';
import type { SheetProps } from './Sheet';
import { Text } from './Text';

export type { SheetProps } from './Sheet';

// .mh-sheet: max 560 wide. The phone-width sheet stops 44px below the top of the window (Sheet README).
const MAX_WIDTH = 560;
const TOP_GAP = 44;
// A dialog keeps a little air above and below it on short windows
const DIALOG_MAX_HEIGHT = 0.85;
const ENTER_SCALE = 0.98;
const ENTER_RISE = 24;

/**
 * Sheet on the web (Sheet README, `platform="web"`): the same props as the
 * phone's Sheet, so every screen uses it unchanged.
 *
 * - From bp-medium: a centred dialog, radius-lg, at most 560 wide, the title
 *   in serif (title-2), actions in a row on the right with the primary last.
 * - Below it: a bottom sheet without the grabber (no drag on the web), actions
 *   stacked full width as on the phone.
 *
 * Both fade in over duration-base with ease-standard (the dialog from 98%
 * scale, the bottom sheet rising 24px) and out with ease-exit; under reduced
 * motion they appear and go at once. The body scrolls when it is taller than
 * the window while the title and actions stay put. Focus is trapped inside and
 * given back on close; Escape, the scrim and the close button dismiss it,
 * except for sheets that must be answered (no `onClose`). The page behind
 * doesn't scroll while it's open.
 */
const NOOP = () => undefined;

export function Sheet({ visible, title, children, actions, onClose, size = 'content', onClosed }: SheetProps) {
  const theme = useTheme();
  const styles = useStyles();
  const bp = useBreakpoint();
  const dialog = bp !== 'compact';
  const { height: windowHeight } = useWindowDimensions();
  const box = useRef<View>(null);
  const [mounted, setMounted] = useState(visible);
  const [shown, setShown] = useState(false);
  const instant = theme.reduceMotion;
  const ms = theme.duration.base;
  const dismissable = !!onClose;
  const closedRef = useRef(onClosed);
  closedRef.current = onClosed;

  useEffect(() => {
    if (visible) {
      setMounted(true);
      const raf = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      return () => cancelAnimationFrame(raf);
    }
    setShown(false);
    if (!mounted) return undefined;
    const finish = () => {
      setMounted(false);
      closedRef.current?.();
    };
    if (instant) {
      finish();
      return undefined;
    }
    const timer = setTimeout(finish, ms);
    return () => clearTimeout(timer);
    // `mounted` is read to know whether a close has anything to finish; it shouldn't restart the effect
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, instant, ms]);

  useFocusTrap(box, visible && mounted, dismissable ? onClose : undefined);
  useScrollLock(visible && mounted);

  if (!mounted) return null;

  const motion: ViewStyle = instant
    ? {}
    : ({
        transitionProperty: 'opacity, transform',
        transitionDuration: `${ms}ms`,
        transitionTimingFunction: shown ? EASE_STANDARD : EASE_EXIT,
      } as unknown as ViewStyle);
  const enterFrom: ViewStyle = dialog ? { opacity: 0, transform: [{ scale: ENTER_SCALE }] } : { opacity: 0, transform: [{ translateY: ENTER_RISE }] };
  const at: ViewStyle = { opacity: 1, transform: dialog ? [{ scale: 1 }] : [{ translateY: 0 }] };
  const maxHeight = dialog ? Math.round(windowHeight * DIALOG_MAX_HEIGHT) : windowHeight - TOP_GAP;

  return (
    // Escape is handled once, by the focus trap of the sheet on top; the Modal's own
    // Escape (on key up, and still mounted while the sheet leaves) would close a second time
    <Modal visible transparent animationType="none" onRequestClose={NOOP}>
      <View style={[styles.wrap, dialog ? styles.wrapDialog : styles.wrapSheet]}>
        <Pressable
          style={[StyleSheet.absoluteFill, styles.scrim, motion, { opacity: shown ? 1 : 0 }]}
          onPress={() => onClose?.()}
          disabled={!dismissable}
          aria-hidden
          tabIndex={-1}
        />
        <View
          ref={box}
          role="dialog"
          aria-modal
          aria-label={title}
          tabIndex={-1}
          testID="sheet"
          style={[styles.box, dialog ? styles.dialog : styles.sheet, { maxHeight }, motion, shown ? at : enterFrom]}
        >
          <View style={styles.head}>
            <Text variant={dialog ? 'title2' : 'headline'} accessibilityRole="header" aria-level={2} style={styles.title}>
              {title}
            </Text>
            {/* No swipe on the web, so every sheet that can be dismissed shows its close button */}
            {dismissable ? <IconButton icon="close" label="Close" variant="soft" onPress={onClose} /> : null}
          </View>
          <ScrollView style={styles.scroll} contentContainerStyle={[styles.body, size === 'large' && styles.bodyLarge]} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {actions ? <View style={[styles.actions, dialog && styles.actionsRow]}>{actions}</View> : null}
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { flex: 1, alignItems: 'center' },
  wrapDialog: { justifyContent: 'center', padding: t.space[6] },
  wrapSheet: { justifyContent: 'flex-end' },
  scrim: { backgroundColor: t.colors.scrim },
  box: {
    width: '100%',
    maxWidth: MAX_WIDTH,
    backgroundColor: t.colors.surfaceRaised,
    boxShadow: t.shadows.overlay,
    paddingHorizontal: t.space[6],
    gap: t.space[4],
    outlineStyle: 'none',
  } as unknown as ViewStyle,
  dialog: { borderRadius: t.radius.lg, paddingTop: t.space[6], paddingBottom: t.space[6] },
  sheet: { borderTopLeftRadius: t.radius.lg, borderTopRightRadius: t.radius.lg, paddingTop: t.space[5], paddingBottom: t.space[6] },
  // A caption under the title (SheetCaption) tucks up with a negative margin, as on the phone.
  // The title sits outside the scrolling body here, so the body starts space-3 lower and the
  // title row gives that space back: plain content keeps its space-4 gap, a caption isn't cut.
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[3], minHeight: t.size.controlSm, marginBottom: -t.space[3] },
  title: { flex: 1 },
  // The body takes what height is left and scrolls; the title and actions stay in view
  scroll: { flexGrow: 0, flexShrink: 1, marginHorizontal: -t.space[6] },
  body: { gap: t.space[4], paddingHorizontal: t.space[6], paddingTop: t.space[3] },
  bodyLarge: { paddingBottom: t.space[2] },
  actions: { gap: t.space[2] },
  // Right-aligned, the primary (passed first) furthest right
  actionsRow: { flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'flex-start', gap: t.space[3], paddingTop: t.space[2] },
}));
