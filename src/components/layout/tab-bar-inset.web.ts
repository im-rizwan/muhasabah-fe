import { create } from 'zustand';
import { TAB_BAR_HEIGHT } from '@/components/ui/TabBar';
import { space } from '@/theme';

/**
 * The web has no floating tab bar (its navigation is the side menu or the
 * drawer), so tab screens keep only a calm space-12 at the foot of their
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

export function tabBarInset(): TabBarInset {
  return { barBottom: 0, barHeight: 0, bottom: space[12], toastBottom: space[10] };
}

export function useTabBarInset(): TabBarInset {
  return tabBarInset();
}
