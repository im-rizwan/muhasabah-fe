import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { makeStyles, useTheme } from '@/theme';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export interface ToastOptions {
  message: string;
  action?: string;
  onAction?: () => void;
  /** default, or danger for genuine system errors (never about worship). */
  tone?: 'default' | 'danger';
  /** An icon, or false for none. Defaults to check. */
  icon?: IconName | false;
}

interface ToastState {
  current: (ToastOptions & { id: number }) | null;
  show: (options: ToastOptions) => void;
  hide: (id?: number) => void;
}

let nextId = 1;

export const useToastStore = create<ToastState>((set, get) => ({
  current: null,
  show: (options) => set({ current: { ...options, id: nextId++ } }),
  hide: (id) => {
    if (id === undefined || get().current?.id === id) set({ current: null });
  },
}));

/** Show a brief confirmation from anywhere: `toast.show({ message: 'Asr logged' })`. */
export const toast = {
  show: (options: ToastOptions) => useToastStore.getState().show(options),
  hide: () => useToastStore.getState().hide(),
};

// Toasts stay at least 5 seconds (3-accessibility.md); longer with a screen
// reader so it can be read and acted on.
const TOAST_MS = 6000;
const TOAST_MS_SCREEN_READER = 10000;
// .mh-toast: 15/20 text, 40px action, max 420 wide, 48 min height.
const TOAST_TEXT = 15;
const TOAST_LINE = 20;
const TOAST_MAX_WIDTH = 420;
const ACTION_MIN_HEIGHT = 40;
const ACTION_RADIUS = 8;
const RISE = 8;

/** Mount once near the root. Renders the current toast at the bottom, above the home indicator. */
export function ToastHost() {
  const current = useToastStore((s) => s.current);
  const hide = useToastStore((s) => s.hide);
  const theme = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const progress = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!current) return undefined;
    progress.value = 0;
    progress.value = withTiming(1, {
      duration: theme.reduceMotion ? theme.duration.fast : theme.duration.slow,
      easing: theme.easing.standard,
    });
    AccessibilityInfo.announceForAccessibility(current.message);
    let cancelled = false;
    AccessibilityInfo.isScreenReaderEnabled()
      .catch(() => false)
      .then((screenReader) => {
        if (cancelled) return;
        timer.current = setTimeout(() => hide(current.id), screenReader ? TOAST_MS_SCREEN_READER : TOAST_MS);
      });
    return () => {
      cancelled = true;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [current, hide, progress, theme]);

  const animated = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: theme.reduceMotion ? 0 : (1 - progress.value) * RISE }],
  }));

  if (!current) return null;
  const danger = current.tone === 'danger';
  const fg = danger ? theme.colors.danger : theme.colors.canvas;

  return (
    <View pointerEvents="box-none" style={[styles.host, { bottom: insets.bottom + theme.space[2] }]}>
      <Animated.View
        style={[styles.toast, danger && styles.danger, animated]}
        accessibilityRole={danger ? 'alert' : undefined}
        accessibilityLiveRegion="polite"
      >
        {current.icon !== false ? <Icon name={current.icon ?? 'check'} size={theme.size.iconSm} rawColor={fg} /> : null}
        <Text style={[styles.message, { color: fg }]}>{current.message}</Text>
        {current.action ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              current.onAction?.();
              hide(current.id);
            }}
            hitSlop={(theme.size.targetMin - ACTION_MIN_HEIGHT) / 2}
            style={styles.action}
          >
            <Text weight={600} style={[styles.actionText, { color: fg }]}>{current.action}</Text>
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  host: { position: 'absolute', left: t.space[5], right: t.space[5], alignItems: 'center' },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    minHeight: t.size.targetMin,
    maxWidth: TOAST_MAX_WIDTH,
    paddingVertical: t.space[2],
    paddingRight: t.space[2],
    paddingLeft: t.space[4],
    borderRadius: t.radius.sm,
    backgroundColor: t.colors.ink,
    boxShadow: t.shadows.overlay,
  },
  danger: { backgroundColor: t.colors.dangerSoft },
  message: { flexShrink: 1, paddingRight: t.space[2], fontSize: TOAST_TEXT, lineHeight: TOAST_LINE },
  action: {
    minHeight: ACTION_MIN_HEIGHT,
    paddingHorizontal: t.space[3],
    borderRadius: ACTION_RADIUS,
    justifyContent: 'center',
  },
  actionText: { fontSize: TOAST_TEXT, lineHeight: TOAST_LINE, textDecorationLine: 'underline' },
}));
