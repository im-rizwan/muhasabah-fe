import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { TAB_BAR_HEIGHT } from '@/components/ui/TabBar';
import { space } from '@/theme';

/**
 * Screen pictures (390x844, 34pt home indicator): the capsule floats 28 above
 * the bottom edge, toasts sit 112 from the bottom and content leaves 128 of
 * padding beneath it (TD-Offline, TD-Sync-error; TabBar README).
 */
const IOS_FLOAT = 28;
const TOAST_FROM_BOTTOM = 112;

/** The capsule's measured height (it grows with large text). */
export const useTabBarLayout = create<{ height: number }>(() => ({ height: TAB_BAR_HEIGHT }));

export interface TabBarInset {
  /** Capsule's distance from the bottom edge. */
  barBottom: number;
  /** Capsule's height. */
  barHeight: number;
  /** Bottom padding for a tab screen's scroll content, so the last row clears the capsule. */
  bottom: number;
  /** Where toasts sit on tab screens (registered by the tabs layout). */
  toastBottom: number;
}

export function tabBarInset(insetBottom: number, barHeight: number, os: string = Platform.OS): TabBarInset {
  // iOS: 28 above the bottom, inside the home indicator's area. Android: space-4 above the gesture handle.
  const barBottom = os === 'ios' ? (insetBottom > 0 ? IOS_FLOAT : space[4]) : insetBottom + space[4];
  const top = barBottom + barHeight;
  const toastBottom = Math.max(TOAST_FROM_BOTTOM + (barBottom - IOS_FLOAT), top + space[2]);
  // Clears the capsule and the toast above it (128 in the pictures)
  const bottom = toastBottom + space[4];
  return { barBottom, barHeight, bottom, toastBottom };
}

/**
 * Space the floating tab bar takes. Tab screens pad their scroll content with
 * `bottom`: `contentContainerStyle={{ paddingBottom: useTabBarInset().bottom }}`.
 * (TabScreen does this for you.)
 */
export function useTabBarInset(): TabBarInset {
  const insets = useSafeAreaInsets();
  const height = useTabBarLayout((s) => s.height);
  return tabBarInset(insets.bottom, height);
}
