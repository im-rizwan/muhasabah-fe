import { create } from 'zustand';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBreakpoint } from '@/components/web/breakpoints';
import { TAB_BAR_HEIGHT } from '@/components/ui/TabBar';
import { space } from '@/theme';

/**
 * At phone width the web has the app's floating tab bar, space-3 from the
 * bottom edge, with content and toasts clear of it. Beside the side menu or the
 * rail there is no bar: tab screens keep a calm space-12 at the foot of their
 * content and toasts sit space-6 from the bottom. Same exports as
 * tab-bar-inset.ts; a test keeps the two in step.
 */
export const useTabBarLayout = create<{ height: number }>(() => ({ height: TAB_BAR_HEIGHT }));

export interface TabBarInset {
  barBottom: number;
  barHeight: number;
  bottom: number;
  toastBottom: number;
}

export function tabBarInset(phone = false, barHeight: number = TAB_BAR_HEIGHT, insetBottom = 0): TabBarInset {
  if (!phone) return { barBottom: 0, barHeight: 0, bottom: space[12], toastBottom: space[6] };
  // Added to an iPhone's home screen there's a home indicator to float above, as in the app (28 there)
  const barBottom = Math.max(space[3], insetBottom - 6);
  const toastBottom = barBottom + barHeight + space[3];
  return { barBottom, barHeight, bottom: toastBottom + space[4], toastBottom };
}

export function useTabBarInset(): TabBarInset {
  const height = useTabBarLayout((s) => s.height);
  return tabBarInset(useBreakpoint() === 'compact', height, useSafeAreaInsets().bottom);
}
