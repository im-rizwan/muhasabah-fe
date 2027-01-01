import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform, Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { makeStyles, useTheme } from '@/theme';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useToastPlacement } from './toast-placement';

export interface ToastOptions {
  message: string;
  action?: string;
  onAction?: () => void;
  /** Something else that can be done with what just happened, before the action. */
  also?: { label: string; onPress: () => void };
  /** default, or danger for genuine system errors (never about worship). */
  tone?: 'default' | 'danger';
  /** An icon, or false for none. Defaults to check. */
  icon?: IconName | false;
}

interface ToastAnchor {
  id: number;
  /** Distance of the toast's bottom edge from the screen's bottom edge. */
  bottom: number;
}

interface ToastState {
  current: (ToastOptions & { id: number }) | null;
  /** Placements registered by what's on screen; the latest wins. */
  anchors: ToastAnchor[];
  show: (options: ToastOptions) => void;
  hide: (id?: number) => void;
  addAnchor: (bottom: number) => number;
  removeAnchor: (id: number) => void;
}

let nextId = 1;
let nextAnchorId = 1;

export const useToastStore = create<ToastState>((set, get) => ({
  current: null,
  anchors: [],
  show: (options) => set({ current: { ...options, id: nextId++ } }),
  hide: (id) => {
    if (id === undefined || get().current?.id === id) set({ current: null });
  },
  addAnchor: (bottom) => {
    const id = nextAnchorId++;
    set((s) => ({ anchors: [...s.anchors, { id, bottom }] }));
    return id;
  },
  removeAnchor: (id) => set((s) => ({ anchors: s.anchors.filter((a) => a.id !== id) })),
}));

/**
 * Where toasts sit (CLAUDE.md, Toast README): 112 from the bottom on a screen
 * with the tab bar (useTabBarInset().toastBottom), 16 above a bottom action
 * (Save, Continue), otherwise 40 (the default). A screen or layout registers
 * its placement while it is shown; pass null to register nothing. Inside a
 * navigator use `useToastAnchorOnFocus` (components/layout) so a screen
 * underneath doesn't keep its placement.
 */
export function useToastAnchor(bottom: number | null): void {
  useEffect(() => {
    if (bottom === null) return undefined;
    const id = useToastStore.getState().addAnchor(bottom);
    return () => useToastStore.getState().removeAnchor(id);
  }, [bottom]);
}

/** Show a brief confirmation from anywhere: `toast.show({ message: 'Asr logged' })`. */
export const toast = {
  show: (options: ToastOptions) => useToastStore.getState().show(options),
  hide: () => useToastStore.getState().hide(),
};

// Toasts stay at least 5 seconds (3-accessibility.md); longer with a screen
// reader so it can be read and acted on.
const TOAST_MS = 6000;
const TOAST_MS_SCREEN_READER = 10000;
// Hover and focus hold a toast on the web only; phones keep their timing exactly
const HOLDS = Platform.OS === 'web';
// .mh-toast: 15/20 text, 40px action, max 420 wide, 48 min height.
const TOAST_TEXT = 15;
const TOAST_LINE = 20;
const TOAST_MAX_WIDTH = 420;
const ACTION_MIN_HEIGHT = 40;
const ACTION_RADIUS = 8;
const RISE = 8;

/** Mount once near the root. Renders the current toast at the registered placement (default: 40 from the bottom). */
export function ToastHost() {
  const current = useToastStore((s) => s.current);
  const hide = useToastStore((s) => s.hide);
  const theme = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const anchor = useToastStore((s) => s.anchors[s.anchors.length - 1]);
  const placement = useToastPlacement();
  const progress = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Held while the pointer is over the toast or its action has focus, each tracked on its own
  const hovering = useRef(false);
  const focusing = useRef(false);
  const stay = useRef(TOAST_MS);
  const { reduceMotion, duration, easing } = theme;

  useEffect(() => {
    // A toast that left by Undo or by another toast takes no hover or focus with it
    hovering.current = false;
    focusing.current = false;
    if (!current) return undefined;
    progress.value = 0;
    progress.value = withTiming(1, {
      duration: reduceMotion ? duration.fast : duration.slow,
      easing: easing.standard,
    });
    AccessibilityInfo.announceForAccessibility(current.message);
    let cancelled = false;
    AccessibilityInfo.isScreenReaderEnabled()
      .catch(() => false)
      .then((screenReader) => {
        if (cancelled) return;
        stay.current = screenReader ? TOAST_MS_SCREEN_READER : TOAST_MS;
        if (!hovering.current && !focusing.current) timer.current = setTimeout(() => hide(current.id), stay.current);
      });
    return () => {
      cancelled = true;
      if (timer.current) clearTimeout(timer.current);
    };
    // Not `theme`: a switch between light and dark would bring the toast in, and read it out, again
  }, [current, hide, progress, reduceMotion, duration, easing]);

  // The web: a toast waits while the pointer is over it or its action has focus (3-accessibility.md), then gets its full time again
  const hold = (which: typeof hovering, on: boolean) => {
    which.current = on;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (!hovering.current && !focusing.current && current) {
      const id = current.id;
      timer.current = setTimeout(() => hide(id), stay.current);
    }
  };
  const pauses = HOLDS ? { onPointerEnter: () => hold(hovering, true), onPointerLeave: () => hold(hovering, false) } : null;
  const focusHolds = HOLDS ? { onFocus: () => hold(focusing, true), onBlur: () => hold(focusing, false) } : null;

  const animated = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: theme.reduceMotion ? 0 : (1 - progress.value) * RISE }],
  }));

  if (!current) return null;
  const danger = current.tone === 'danger';
  const fg = danger ? theme.colors.danger : theme.colors.canvas;

  const { also } = current;
  const words = (
    <>
      {current.icon !== false ? <Icon name={current.icon ?? 'check'} size={theme.size.iconSm} rawColor={fg} /> : null}
      <Text style={[styles.message, { color: fg }]}>{current.message}</Text>
    </>
  );
  const action = current.action ? (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        current.onAction?.();
        hide(current.id);
      }}
      hitSlop={(theme.size.targetMin - ACTION_MIN_HEIGHT) / 2}
      style={styles.action}
      {...focusHolds}
    >
      <Text weight={600} style={[styles.actionText, { color: fg }]}>{current.action}</Text>
    </Pressable>
  ) : null;

  return (
    <View pointerEvents="box-none" style={[styles.host, placement, { bottom: anchor?.bottom ?? placement?.bottom ?? insets.bottom + theme.space[2] }]}>
      <Animated.View
        style={[styles.toast, also && styles.two, danger && styles.danger, animated]}
        accessibilityRole={danger ? 'alert' : undefined}
        accessibilityLiveRegion="polite"
        {...(HOLDS && !danger ? { role: 'status' as const } : null)}
        {...pauses}
      >
        {also ? (
          <>
            <View style={styles.wordsAlone}>{words}</View>
            <View style={styles.both}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  // It can say what came of it in a toast of its own
                  hide(current.id);
                  also.onPress();
                }}
                hitSlop={{ top: (theme.size.targetMin - ACTION_MIN_HEIGHT) / 2, bottom: (theme.size.targetMin - ACTION_MIN_HEIGHT) / 2 }}
                style={styles.action}
                {...focusHolds}
              >
                <Text weight={600} style={[styles.actionText, { color: fg }]}>{also.label}</Text>
              </Pressable>
              {action}
            </View>
          </>
        ) : (
          <>
            {words}
            {action}
          </>
        )}
      </Animated.View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  // Centred, space-4 from the screen sides
  host: { position: 'absolute', left: t.space[4], right: t.space[4], alignItems: 'center' },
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
  // With two things to press, the words have the width to themselves
  two: { flexDirection: 'column', alignItems: 'stretch', gap: 0 },
  wordsAlone: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], paddingTop: t.space[2], paddingRight: t.space[2] },
  both: { flexDirection: 'row', justifyContent: 'flex-end' },
  actionText: { fontSize: TOAST_TEXT, lineHeight: TOAST_LINE, textDecorationLine: 'underline' },
}));
