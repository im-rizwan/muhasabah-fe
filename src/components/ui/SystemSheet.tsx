import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ScreenStack, ScreenStackItem } from 'react-native-screens';
import { makeStyles, useTheme } from '@/theme';
import { IconButton } from './IconButton';
import type { SheetProps } from './Sheet';
import { Text } from './Text';

// Large sheets stop short of the status bar, as the app's own sheet does.
export const SYSTEM_SHEET_LARGE_MAX = 0.9;
/**
 * If the system never reports that the sheet has gone (it always should),
 * onClosed still runs, so a sheet flow that waits for it never gets stuck.
 */
export const SYSTEM_SHEET_CLOSE_FALLBACK_MS = 1000;

/**
 * Sheet on iPhone with iOS 26 or later: Apple's own sheet
 * (UISheetPresentationController, through react-native-screens' formSheet),
 * which carries the system Liquid Glass material by itself. Same props and
 * behaviour as the app's own sheet: it sizes to its content (large sheets stop
 * at 90% of the screen and scroll inside), shows the system grabber and swipes
 * down to dismiss when it has `onClose` (and can't be swiped away without
 * one), keeps clear of the keyboard (the system does), and calls `onClosed`
 * once it has gone, so the next sheet in a flow opens after it. The title row,
 * body and stacked actions inside are the app's own. `solid` paints it with
 * surface-raised instead of glass, for sacred text.
 *
 * The sheet is presented from a small screen stack of its own, rendered where
 * the Sheet is, so its content keeps the caller's React context.
 */
export function SystemSheet({ visible, title, children, actions, onClose, closeButton, size = 'content', onClosed, solid }: SheetProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { height: windowHeight } = useWindowDimensions();
  // The stack stays mounted until the sheet has gone; the sheet's screen only while it's presented.
  const [mounted, setMounted] = useState(visible);
  const [presented, setPresented] = useState(visible);
  // A new screen id for each opening, so a sheet reopened while closing is a new presentation.
  const [opening, setOpening] = useState(0);
  const wasVisible = useRef(visible);
  const closing = useRef(false);
  const dismissedBySwipe = useRef(false);
  const fallback = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onClosedRef = useRef(onClosed);
  onClosedRef.current = onClosed;
  const dismissable = !!onClose;

  const finishClose = useCallback(() => {
    if (fallback.current) clearTimeout(fallback.current);
    fallback.current = null;
    if (!closing.current && !dismissedBySwipe.current) return;
    closing.current = false;
    dismissedBySwipe.current = false;
    setPresented(false);
    setMounted(false);
    onClosedRef.current?.();
  }, []);

  useEffect(() => {
    const opened = visible && !wasVisible.current;
    wasVisible.current = visible;
    if (visible) {
      // Already presented on mount: nothing to do
      if (!opened) return undefined;
      closing.current = false;
      dismissedBySwipe.current = false;
      setOpening((n) => n + 1);
      setMounted(true);
      setPresented(true);
      return undefined;
    }
    if (!mounted) return undefined;
    if (dismissedBySwipe.current) {
      // Swiped away: the system has already finished its animation
      finishClose();
      return undefined;
    }
    closing.current = true;
    setPresented(false);
    fallback.current = setTimeout(finishClose, SYSTEM_SHEET_CLOSE_FALLBACK_MS);
    return () => {
      if (fallback.current) clearTimeout(fallback.current);
      fallback.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  if (!mounted) return null;

  const body = <View style={styles.body}>{children}</View>;

  return (
    <ScreenStack
      testID="system-sheet-stack"
      style={styles.host}
      // Never catches touches meant for the screen it sits on, even while the sheet closes
      pointerEvents="box-none"
      // Sent when a presentation or dismissal has finished
      onFinishTransitioning={() => {
        if (closing.current) finishClose();
      }}
    >
      <ScreenStackItem
        screenId="sheet-host"
        activityState={2}
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        headerConfig={{ hidden: true }}
      />
      {presented ? (
        <ScreenStackItem
          key={opening}
          testID="system-sheet-screen"
          screenId={`sheet-${opening}`}
          activityState={2}
          stackPresentation="formSheet"
          sheetAllowedDetents="fitToContents"
          sheetGrabberVisible={dismissable}
          gestureEnabled={dismissable}
          headerConfig={{ hidden: true }}
          // Transparent lets the system material show; solid keeps sacred text off glass
          contentStyle={{ backgroundColor: solid ? theme.colors.surfaceRaised : 'transparent' }}
          onDismissed={() => {
            // Swiped down: the sheet is gone; tell the caller, who closes it
            dismissedBySwipe.current = true;
            setPresented(false);
            onClose?.();
          }}
        >
          <GestureHandlerRootView style={styles.gestureRoot}>
            <View
              accessibilityLabel={title}
              style={[styles.sheet, size === 'large' && { maxHeight: windowHeight * SYSTEM_SHEET_LARGE_MAX }]}
              testID="system-sheet"
            >
              <View style={styles.head}>
                <Text variant="headline" accessibilityRole="header" style={styles.title}>
                  {title}
                </Text>
                {closeButton && onClose ? <IconButton icon="close" label="Close" variant="soft" onPress={onClose} /> : null}
              </View>
              {size === 'large' ? (
                <ScrollView keyboardShouldPersistTaps="handled" style={styles.scroll} contentContainerStyle={styles.scrollBody}>
                  {body}
                </ScrollView>
              ) : (
                body
              )}
              {actions ? <View style={styles.actions}>{actions}</View> : null}
            </View>
          </GestureHandlerRootView>
        </ScreenStackItem>
      ) : null}
    </ScreenStack>
  );
}

const useStyles = makeStyles((t) => ({
  // Takes no room where it's rendered; the sheet itself is presented by the system
  host: { ...StyleSheet.absoluteFillObject },
  // Sized by its content (no flex), so the system can fit the sheet to it
  gestureRoot: { flexGrow: 0 },
  sheet: {
    // The system adds the home indicator's inset beneath content-sized sheets
    paddingTop: t.space[6],
    paddingBottom: t.space[6],
    paddingHorizontal: t.space[6],
    gap: t.space[4],
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[3] },
  title: { flex: 1 },
  body: { gap: t.space[4] },
  scroll: { flexShrink: 1 },
  scrollBody: { paddingBottom: t.space[2] },
  actions: { gap: t.space[2] },
}));
