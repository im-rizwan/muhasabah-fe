import { useEffect, useState, type ReactNode } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, useTheme } from '@/theme';
import { usesSystemGlass } from '@/theme/system-glass';
import { IconButton } from './IconButton';
import { SystemSheet } from './SystemSheet';
import { Text } from './Text';

export interface SheetProps {
  visible: boolean;
  title: string;
  children?: ReactNode;
  /** Buttons, primary first; stacked full width. */
  actions?: ReactNode;
  /**
   * Called when the person dismisses the sheet (swipe down, scrim tap, Android
   * back). Leave it out for sheets that must be answered, like signing in again.
   */
  onClose?: () => void;
  /** Shows a close button in the header (the country chooser). */
  closeButton?: boolean;
  /** `large` for choosers with long lists: the body scrolls. Default fits content. */
  size?: 'content' | 'large';
  /** Called after the closing animation, when the sheet is gone. */
  onClosed?: () => void;
  /**
   * Paint the sheet with the solid surface instead of the system's glass
   * material (iOS 26+). Required for any sheet that shows Quran, hadith or
   * dhikr text: sacred text never sits on glass. Other platforms' sheets are
   * always solid.
   */
  solid?: boolean;
}

// .mh-sheet--ios uses 28px top corners; Android uses radius-lg.
const IOS_SHEET_RADIUS = 28;
// Grabber sizes from .mh-sheet__grabber (iOS) and .mh-sheet--android.
const GRABBER = Platform.select({ android: { width: 32, height: 4 }, default: { width: 36, height: 5 } });
const GRABBER_OPACITY = 0.6;
// Large sheets stop short of the status bar, like a large detent.
const LARGE_MAX = 0.9;
// Drag past a quarter of the sheet, or flick down, to dismiss.
const DISMISS_FRACTION = 0.25;
const DISMISS_VELOCITY = 800;

/**
 * A focused task that rises over the current screen. One decision per sheet.
 * Traps focus while open and returns it on close.
 *
 * On iPhone with iOS 26 or later it is Apple's own sheet, which carries the
 * system Liquid Glass material (SystemSheet); everywhere else it is the sheet
 * drawn here, in a platform Modal.
 */
export function Sheet(props: SheetProps) {
  return usesSystemGlass() ? <SystemSheet {...props} /> : <CustomSheet {...props} />;
}

/** The app's own sheet (iPad, iOS before 26, Android). */
function CustomSheet({ visible, title, children, actions, onClose, closeButton, size = 'content', onClosed }: SheetProps) {
  const theme = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  const [sheetHeight, setSheetHeight] = useState(0);
  const offset = useSharedValue(windowHeight);
  const scrim = useSharedValue(0);
  const dismissable = !!onClose;
  const reduce = theme.reduceMotion;

  useEffect(() => {
    if (visible) setMounted(true);
  }, [visible]);

  useEffect(() => {
    if (!mounted) return;
    if (visible) {
      const enter = { duration: reduce ? theme.duration.fast : theme.duration.slow, easing: theme.easing.standard };
      offset.value = reduce ? 0 : offset.value;
      offset.value = withTiming(0, enter);
      scrim.value = withTiming(1, enter);
    } else {
      const exit = { duration: reduce ? theme.duration.fast : theme.duration.base, easing: theme.easing.exit };
      scrim.value = withTiming(0, exit);
      offset.value = withTiming(reduce ? 0 : sheetHeight || windowHeight, exit, (finished) => {
        if (finished) runOnJS(finishClose)();
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, mounted]);

  function finishClose() {
    setMounted(false);
    offset.value = windowHeight;
    onClosed?.();
  }

  const pan = Gesture.Pan()
    .enabled(dismissable)
    .onUpdate((e) => {
      offset.value = Math.max(0, e.translationY);
    })
    .onEnd((e) => {
      const past = e.translationY > sheetHeight * DISMISS_FRACTION || e.velocityY > DISMISS_VELOCITY;
      if (past && onClose) {
        runOnJS(onClose)();
      } else {
        offset.value = withTiming(0, { duration: theme.duration.base, easing: theme.easing.standard });
      }
    });

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: offset.value }],
    opacity: reduce ? scrim.value : 1,
  }));
  const scrimStyle = useAnimatedStyle(() => ({ opacity: scrim.value }));

  if (!mounted) return null;

  const body = <View style={styles.body}>{children}</View>;

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => onClose?.()}
    >
      <GestureHandlerRootView style={StyleSheet.absoluteFill}>
        <KeyboardAvoidingView behavior="padding" style={styles.wrap}>
          <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, scrimStyle]}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => onClose?.()}
              disabled={!dismissable}
              accessibilityElementsHidden
              importantForAccessibility="no"
            />
          </Animated.View>
          <Animated.View
            accessibilityViewIsModal
            accessibilityLabel={title}
            onLayout={(e) => setSheetHeight(e.nativeEvent.layout.height)}
            style={[
              styles.sheet,
              size === 'large' && { maxHeight: windowHeight * LARGE_MAX },
              {
                // Screens 43/52/55 end their actions space-6 above the sheet's own
                // space-6 padding (48 in all, home indicator included); 22 ends at space-6.
                paddingBottom: actions
                  ? Math.max(theme.space[6] * 2, insets.bottom + theme.space[4])
                  : Math.max(theme.space[6], insets.bottom + theme.space[2]),
              },
              sheetStyle,
            ]}
          >
            <GestureDetector gesture={pan}>
              <View style={styles.handleArea}>
                <View style={styles.grabber} />
                <View style={styles.head}>
                  <Text variant="headline" accessibilityRole="header" style={styles.title}>
                    {title}
                  </Text>
                  {closeButton && onClose ? <IconButton icon="close" label="Close" variant="soft" onPress={onClose} /> : null}
                </View>
              </View>
            </GestureDetector>
            {size === 'large' ? (
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scrollBody}>
                {body}
              </ScrollView>
            ) : (
              body
            )}
            {actions ? <View style={styles.actions}>{actions}</View> : null}
          </Animated.View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { flex: 1, justifyContent: 'flex-end' },
  scrim: { backgroundColor: t.colors.scrim },
  sheet: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 560,
    backgroundColor: t.colors.surfaceRaised,
    borderTopLeftRadius: Platform.OS === 'ios' ? IOS_SHEET_RADIUS : t.radius.lg,
    borderTopRightRadius: Platform.OS === 'ios' ? IOS_SHEET_RADIUS : t.radius.lg,
    boxShadow: t.shadows.overlay,
    paddingTop: t.space[2],
    paddingHorizontal: t.space[6],
    gap: t.space[4],
  },
  handleArea: { gap: t.space[4] },
  grabber: {
    alignSelf: 'center',
    width: GRABBER.width,
    height: GRABBER.height,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.lineStrong,
    opacity: GRABBER_OPACITY,
    marginTop: Platform.OS === 'android' ? t.space[3] : t.space[1],
    marginBottom: Platform.OS === 'android' ? t.space[1] : 0,
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[3] },
  title: { flex: 1 },
  body: { gap: t.space[4] },
  scrollBody: { paddingBottom: t.space[2] },
  actions: { gap: t.space[2] },
}));
