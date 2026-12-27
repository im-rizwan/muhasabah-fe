import type { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { Easing } from 'react-native';
import { ARRIVE_SHIFT } from '@/components/motion/Arrive';
import { duration, easing } from '@/theme';

type Options = Extract<NonNullable<ComponentProps<typeof Tabs>['screenOptions']>, { transitionSpec?: unknown }>;

/**
 * Moving between the five tabs: the page left fades as the page opened comes
 * in, a short way from the side its tab is on. The native side runs it, so a
 * busy app doesn't make it stutter, and the bar and the new page can be
 * pressed while it plays. Nothing moves under reduced motion.
 */
export function tabMotion(reduceMotion: boolean): Pick<Options, 'animation' | 'transitionSpec' | 'sceneStyleInterpolator'> {
  if (reduceMotion) return { animation: 'none' };
  return {
    animation: 'shift',
    transitionSpec: { animation: 'timing', config: { duration: duration.base, easing: Easing.bezier(...easing.standard) } },
    sceneStyleInterpolator: ({ current }) => ({
      sceneStyle: {
        opacity: current.progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] }),
        transform: [{ translateX: current.progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [-ARRIVE_SHIFT, 0, ARRIVE_SHIFT] }) }],
      },
    }),
  };
}
