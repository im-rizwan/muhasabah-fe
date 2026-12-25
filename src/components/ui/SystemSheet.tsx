import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenStack, ScreenStackItem } from 'react-native-screens';
import { makeStyles, useTheme } from '@/theme';
import { withAlpha } from '@/utils/color';
import { IconButton } from './IconButton';
import type { SheetProps } from './Sheet';
import { Text } from './Text';

// Large sheets stop short of the status bar, as the app's own sheet does,
// and never ask for more than the system's tallest sheet, which would clip their foot.
export const SYSTEM_SHEET_LARGE_MAX = 0.9;
/**
 * If the system never reports that the sheet has gone (it always should),
 * onClosed still runs, so a sheet flow that waits for it never gets stuck.
 */
export const SYSTEM_SHEET_CLOSE_FALLBACK_MS = 1000;
/** How much of the sheet's own colour lies over the system's glass. */
export const GLASS_FILL = 0.8;

/**
 * Sheet on iPhone with iOS 26 or later: Apple's own sheet
 * (UISheetPresentationController, through react-native-screens' formSheet),
 * which carries the system Liquid Glass material by itself. Same props and
 * behaviour as the app's own sheet: it sizes to its content (large sheets stop
 * at 90% of the screen, never taller than the system allows, and scroll
 * inside), shows the system grabber and swipes
 * down to dismiss when it has `onClose` (and can't be swiped away without
 * one), keeps clear of the keyboard (the system lifts it, and it gets no
 * taller than what is left, so its actions stay in sight), and calls `onClosed`
 * once it has gone, so the next sheet in a flow opens after it. The title row,
 * body and stacked actions inside are the app's own. `solid` paints it with
 * surface-raised instead of glass, for sacred text.
 *
 * The sheet is presented from a small screen stack of its own, rendered where
 * the Sheet is, so its content keeps the caller's React context.
 */
export function SystemSheet({ visible, title, children, actions, onClose, onClosed, solid }: SheetProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [keyboard, setKeyboard] = useState(0);
  const largeMax = Math.min(windowHeight * SYSTEM_SHEET_LARGE_MAX, windowHeight - insets.top - Math.max(insets.bottom, keyboard) - theme.space[4]);
  // The stack stays mounted until the sheet has gone; the sheet's screen only while it's presented.
  const [mounted, setMounted] = useState(visible);
  const [presented, setPresented] = useState(visible);
  // A new screen id for each opening, so a sheet reopened while closing is a new presentation.
  const [opening, setOpening] = useState(0);
  const wasVisible = useRef(visible);
  const closing = useRef(false);
  // True from asking the system to present the sheet until it says the presentation has finished
  const presenting = useRef(visible);
  const dismissedBySwipe = useRef(false);
  const fallback = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onClosedRef = useRef(onClosed);
  onClosedRef.current = onClosed;
  const dismissable = !!onClose;

  const finishClose = useCallback(() => {
    if (fallback.current) clearTimeout(fallback.current);
    fallback.current = null;
    if (!closing.current && !dismissedBySwipe.current) return;
    presenting.current = false;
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
      presenting.current = true;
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

  useEffect(() => {
    if (!mounted) return undefined;
    const subs = [
      Keyboard.addListener('keyboardWillShow', (e) => setKeyboard(e.endCoordinates.height)),
      Keyboard.addListener('keyboardWillHide', () => setKeyboard(0)),
    ];
    return () => {
      subs.forEach((s) => s.remove());
      setKeyboard(0);
    };
  }, [mounted]);
  // Shorter with the keyboard up, its body may scroll: the field being typed in stays on show
  const scroller = useRef<ScrollView>(null);
  const content = useRef<View>(null);
  function revealFocused(viewport: number) {
    const field = keyboard ? TextInput.State.currentlyFocusedInput?.() : null;
    if (!field || !content.current) return;
    field.measureLayout(content.current, (_x, y, _w, height) => {
      const foot = theme.space[4] + y + height + theme.space[8];
      if (foot > viewport && height <= viewport) scroller.current?.scrollTo({ y: foot - viewport, animated: false });
    });
  }

  if (!mounted) return null;

  const body = (
    <View ref={content} collapsable={false} style={styles.body}>
      {children}
    </View>
  );

  return (
    <ScreenStack
      testID="system-sheet-stack"
      style={styles.host}
      // Never catches touches meant for the screen it sits on. While the sheet is up it covers
      // that screen anyway, and the system gives the sheet its own touch handling; box-none
      // then only keeps the sheet's content reachable for tests, which walk the React tree.
      pointerEvents={presented ? 'box-none' : 'none'}
      // Sent when a presentation or dismissal has finished
      onFinishTransitioning={() => {
        if (presenting.current) {
          // The end of the opening, even if a close was asked for meanwhile: the dismissal's own end follows
          presenting.current = false;
          return;
        }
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
          // The system's glass, under enough of the sheet's own colour that a dark button behind it
          // doesn't show as a band across the form; solid keeps sacred text off glass altogether
          // On the screen itself, not through contentStyle, which would lay it down twice
          style={{ backgroundColor: solid ? theme.colors.surfaceRaised : withAlpha(theme.colors.surfaceRaised, GLASS_FILL) }}
          onDismissed={() => {
            // Already closing because the caller asked: not a swipe
            if (closing.current) return;
            // Swiped down: the sheet is gone; tell the caller, who closes it
            presenting.current = false;
            dismissedBySwipe.current = true;
            setPresented(false);
            onClose?.();
          }}
        >
          <GestureHandlerRootView style={styles.gestureRoot}>
            {/* Kept as a view of its own (never flattened): react-native-screens moves a ScrollView it finds
                right under the sheet's screen to the top left corner, over the title */}
            <View
              collapsable={false}
              accessibilityLabel={title}
              style={[styles.sheet, { maxHeight: largeMax }]}
              testID="system-sheet"
            >
              <View style={styles.head}>
                <Text variant="headline" accessibilityRole="header" style={styles.title}>
                  {title}
                </Text>
                {onClose ? <IconButton icon="close" label="Close" variant="soft" onPress={onClose} /> : null}
              </View>
              {/* As tall as what's in it; past the screen's height it scrolls, with the title and actions in place */}
              <ScrollView
                ref={scroller}
                keyboardShouldPersistTaps="handled"
                onLayout={(e) => revealFocused(e.nativeEvent.layout.height)}
                alwaysBounceVertical={false}
                style={styles.scroll}
                contentContainerStyle={styles.scrollBody}
              >
                {body}
              </ScrollView>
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
  host: { ...StyleSheet.absoluteFill },
  // Sized by its content (no flex), so the system can fit the sheet to it
  gestureRoot: { flexGrow: 0 },
  sheet: {
    // The system adds the home indicator's inset beneath content-sized sheets
    paddingTop: t.space[6],
    paddingBottom: t.space[6],
    paddingHorizontal: t.space[6],
    gap: t.space[4],
  },
  // No zIndex here: it would put the scroll view first among the sheet's views, where react-native-screens
  // finds it and moves it over the title (see the view above)
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[3] },
  title: { flex: 1 },
  body: { gap: t.space[4] },
  // Starts right under the title, with the gap inside it: a scroll view cuts off what's drawn above
  // its first line, and a caption under the title tucks up there (SheetCaption)
  scroll: { flexGrow: 0, flexShrink: 1, marginTop: -t.space[4] },
  scrollBody: { paddingTop: t.space[4], paddingBottom: t.space[2] },
  actions: { gap: t.space[2] },
}));
