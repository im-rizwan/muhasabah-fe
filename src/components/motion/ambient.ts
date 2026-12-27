import { useEffect } from 'react';
import {
  cancelAnimation,
  Easing,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useInFront } from './useInFront';

/**
 * One clock drives every ambient animation on a screen (Motif, Loader), so a
 * dozen twinkling squares cost one animation rather than twelve. It counts
 * milliseconds and wraps at a common multiple of every cycle in use, so no
 * element jumps when it wraps.
 *
 * Cycles (from web-reference bundle.css; each "alternate" animation's full
 * period is twice its duration):
 *   breathe  duration-ambient (6s)        -> 12s
 *   drift    duration-ambient x 1.4 (8.4s) -> 16.8s
 *   twinkle  3.6s                          -> 7.2s
 *   step     2.5s                          -> 5s
 *   trace    2.4s (Loader)                 -> 2.4s
 * Their least common multiple is 1,260,000 ms (21 minutes).
 */
const CLOCK_WRAP_MS = 1_260_000;

export function useAmbientClock(running: boolean): SharedValue<number> {
  const clock = useSharedValue(0);
  const inFront = useInFront();
  useEffect(() => {
    if (!running || !inFront) {
      cancelAnimation(clock);
      clock.value = 0;
      return undefined;
    }
    clock.value = 0;
    clock.value = withRepeat(withTiming(CLOCK_WRAP_MS, { duration: CLOCK_WRAP_MS, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(clock);
  }, [running, inFront, clock]);
  return clock;
}

/**
 * Position 0..1 of an `ease-in-out infinite alternate` CSS animation of the
 * given duration and delay at time `t` (ms). Sine easing matches ease-in-out
 * closely enough for motion this slow.
 */
export function alternate(t: number, durationMs: number, delayMs = 0): number {
  'worklet';
  const local = Math.max(0, t - delayMs) % (durationMs * 2);
  const linear = local < durationMs ? local / durationMs : 2 - local / durationMs;
  return 0.5 - Math.cos(linear * Math.PI) / 2;
}
