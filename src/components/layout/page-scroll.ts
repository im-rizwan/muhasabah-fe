import { createContext, useMemo } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, ScrollView } from 'react-native';
import { useAnimatedRef, useSharedValue, type AnimatedRef, type SharedValue } from 'react-native-reanimated';
import { useScreenInsets } from './screen-insets';
import { useTabBarInset } from './tab-bar-inset';

/**
 * The page something is dragged on, for a list that has to move it on when the
 * finger comes to an end of it (DragList). A page that has such a list gives
 * it with `usePageScroll`; every other page does without.
 */
export interface PageScroll {
  ref: AnimatedRef<ScrollView>;
  /** How far it is scrolled, how much of it is seen, and how long it is. */
  at: SharedValue<number>;
  seen: SharedValue<number>;
  long: SharedValue<number>;
  /** How much of it is under the status bar, and under the tab bar. */
  top: number;
  foot: number;
}

export const PageScrollContext = createContext<PageScroll | null>(null);

/** `page` for the context, and `props` for the ScrollView. For a tab's page. */
export function usePageScroll() {
  const ref = useAnimatedRef<ScrollView>();
  const at = useSharedValue(0);
  const seen = useSharedValue(0);
  const long = useSharedValue(0);
  const { top } = useScreenInsets();
  const { bottom: foot } = useTabBarInset();
  return useMemo(
    () => ({
      page: { ref, at, seen, long, top, foot } satisfies PageScroll,
      props: {
        scrollEventThrottle: 16,
        onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
          at.value = e.nativeEvent.contentOffset.y;
        },
        onLayout: (e: LayoutChangeEvent) => {
          seen.value = e.nativeEvent.layout.height;
        },
        onContentSizeChange: (_: number, height: number) => {
          long.value = height;
        },
      },
    }),
    [ref, at, seen, long, top, foot]
  );
}
