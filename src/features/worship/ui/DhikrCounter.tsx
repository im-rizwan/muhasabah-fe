import { useEffect, useMemo, useRef } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';
import Animated, { useAnimatedProps, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { Text } from '@/components/ui/Text';
import { makeStyles, useTheme } from '@/theme';
import { decorativeSvgProps } from '@/utils/a11y';
import { withAlpha } from '@/utils/color';
import { haptics } from '@/utils/haptics';
import { countSpoken, countText, DEFAULT_GOAL, filledSpoken, fillsRing, pointsAround, ringOf, roundsCaption } from '../dhikr';

/** DK-Counter: a 272pt circle, the points' centres 14pt in from the edge. */
export const COUNTER_SIZE = 272;
const POINT_INSET = 14;
/** Absolute children sit inside the 1pt line. */
const BORDER = 1;
const CENTRE = COUNTER_SIZE / 2;

// How large a point is: 8 for a round of 33, larger when there are only a few, smaller when they stand close
const FEW = 12;
const POINT_FEW = 12;
const POINT = 8;
const POINT_SHARE = 0.64;
/** Past this many every tenth point is a little larger, as a tasbih's markers are, so a hundred can be read at a glance. */
const TENS_FROM = 40;
const TEN_GROWS = 2.4;
const TEN_ALPHA = 0.5;

// The ring inside, for more than a hundred: a point for each hundred while they can be told apart, then a line
const ROUNDS_INSET = 32;
const ROUND_POINT = 6;
const MAX_ROUND_POINTS = 20;
const ROUNDS_LINE = 3;
const ROUNDS_R = CENTRE - ROUNDS_INSET;
const ROUNDS_LENGTH = 2 * Math.PI * ROUNDS_R;
const ROUNDS_PATH = `M${CENTRE} ${ROUNDS_INSET}a${ROUNDS_R} ${ROUNDS_R} 0 0 1 0 ${ROUNDS_R * 2}a${ROUNDS_R} ${ROUNDS_R} 0 0 1 0 ${-ROUNDS_R * 2}`;

// A tap: the point grows into its place and one thin ring leaves it. A full circle: one ring leaves the whole circle.
const TAP_FROM = 0.3;
const LIGHT_GROWS = 9;
const LIGHT_OPACITY = 0.5;
const FULL_MS = 760;
const QUICK_TAPS = 4;
const FULL_SCALE = 1.13;
const FULL_OPACITY = 0.45;
// Another number: the points turn a little into their new places
const TURN_DEG = -10;
const PRESS_SCALE = 0.985;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);

/**
 * A light tap each count, a slightly stronger one each time the circle is full
 * (flows/07), on Android as well as iOS (src/utils/haptics). A screen reader
 * also hears that ("Two rounds of 33"): VoiceOver doesn't reliably read a
 * changed value on the focused element.
 */
export function countHaptic(next: number, goal: number = DEFAULT_GOAL): void {
  const full = fillsRing(next, goal);
  haptics.count(full);
  if (full) AccessibilityInfo.announceForAccessibility(filledSpoken(next, goal));
}

/** The circle's text is sized for the 272pt circle: large text grows it this far at most (the count is in the button's value). */
const MAX_TEXT_SCALE = 1.5;

/** How wide a point is when this many stand around the circle. */
export function pointSize(points: number): number {
  if (points <= FEW) return POINT_FEW;
  return Math.min(POINT, ((2 * Math.PI * (CENTRE - POINT_INSET)) / points) * POINT_SHARE);
}

const isTen = (i: number, points: number) => points > TENS_FROM && (i + 1) % 10 === 0;
const radiusAt = (i: number, points: number) => (pointSize(points) + (isTen(i, points) ? TEN_GROWS : 0)) / 2;

/** One path for many points: a hundred views would make every tap slow on a small phone. */
function dots(at: { x: number; y: number }[], radius: (i: number) => number, from: number, to: number, only?: (i: number) => boolean): string {
  let d = '';
  for (let i = from; i < to; i += 1) {
    if (only && !only(i)) continue;
    const { x, y } = at[i]!;
    const r = radius(i);
    d += `M${(x - r).toFixed(2)} ${y.toFixed(2)}a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(r * 2).toFixed(2)} 0a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(-r * 2).toFixed(2)} 0`;
  }
  return d;
}

export interface DhikrCounterProps {
  count: number;
  /** The number being counted to: the circle has that many points. */
  goal?: number;
  /** The chosen dhikr's name, for the screen reader. */
  name: string;
  /** From the API (dhikr-types arabicText); none for a dhikr the person added. */
  arabicText?: string | null;
  onCount: () => void;
}

/**
 * The whole circle is the button. One point for each count, as many as the
 * number chosen, filling around the edge and then beginning again; past a
 * hundred it goes round in hundreds and a small ring inside keeps them. It
 * can always be counted past the number. No sound.
 */
export function DhikrCounter({ count, goal = DEFAULT_GOAL, name, arabicText, onCount }: DhikrCounterProps) {
  const theme = useTheme();
  const styles = useStyles();
  const c = theme.colors;
  const { points, lit, rounds, full, share } = ringOf(count, goal);
  const at = useMemo(() => pointsAround(COUNTER_SIZE, POINT_INSET, points), [points]);
  const all = useMemo(() => dots(at, (i) => radiusAt(i, points), 0, points), [at, points]);
  const tens = useMemo(() => dots(at, (i) => radiusAt(i, points), 0, points, (i) => isTen(i, points)), [at, points]);
  // The newest point is drawn by itself, so it can grow into its place
  const settled = useMemo(() => dots(at, (i) => radiusAt(i, points), 0, Math.max(0, lit - 1)), [at, points, lit]);
  const newest = lit > 0 ? at[lit - 1]! : null;
  const newestR = lit > 0 ? radiusAt(lit - 1, points) : 0;

  const tap = useSharedValue(1);
  const filled = useSharedValue(1);
  const leaving = useSharedValue(0);
  const turned = useSharedValue(1);
  const was = useRef({ count, goal });
  useEffect(() => {
    const before = was.current;
    was.current = { count, goal };
    if (theme.reduceMotion) return;
    const ease = theme.easing.standard;
    if (before.goal !== goal) {
      turned.value = 0;
      turned.value = withTiming(1, { duration: theme.duration.slow, easing: ease });
      return;
    }
    // Quick taps can be drawn two or three at a time
    const taps = count - before.count;
    if (taps < 1 || taps > QUICK_TAPS) return;
    tap.value = 0;
    tap.value = withTiming(1, { duration: theme.duration.slow, easing: ease });
    if (Array.from({ length: taps }, (_, i) => count - i).some((n) => fillsRing(n, goal))) {
      filled.value = 0;
      filled.value = withTiming(1, { duration: FULL_MS, easing: ease });
    } else if (fillsRing(before.count, goal)) {
      leaving.value = 1;
      leaving.value = withTiming(0, { duration: theme.duration.slow, easing: ease });
    }
  }, [count, goal, theme, tap, filled, leaving, turned]);

  const newestProps = useAnimatedProps(() => ({ r: newestR * (TAP_FROM + (1 - TAP_FROM) * Math.min(1, tap.value * 1.6)) }));
  const lightProps = useAnimatedProps(() => ({ r: newestR + LIGHT_GROWS * tap.value, opacity: LIGHT_OPACITY * (1 - tap.value) }));
  const leavingProps = useAnimatedProps(() => ({ opacity: leaving.value }));
  const fullStyle = useAnimatedStyle(() => ({ opacity: FULL_OPACITY * (1 - filled.value), transform: [{ scale: 1 + (FULL_SCALE - 1) * filled.value }] }));
  const ringStyle = useAnimatedStyle(() => ({ opacity: turned.value, transform: [{ rotate: `${TURN_DEG * (1 - turned.value)}deg` }] }));

  return (
    <View style={styles.box}>
      <Animated.View pointerEvents="none" style={[styles.full, fullStyle]} />
      <Pressable
        onPress={onCount}
        accessibilityRole="button"
        accessibilityLabel={`Count one more. ${name}`}
        accessibilityValue={{ text: countSpoken(count, goal) }}
        style={({ pressed }) => [styles.circle, pressed && styles.pressed, pressed && !theme.reduceMotion && styles.given]}
      >
        <Animated.View pointerEvents="none" style={[styles.ring, ringStyle]}>
          <Svg width={COUNTER_SIZE} height={COUNTER_SIZE} viewBox={`0 0 ${COUNTER_SIZE} ${COUNTER_SIZE}`} testID="dhikr-ring" {...decorativeSvgProps}>
            <Path d={all} fill={c.line} />
            {tens ? <Path d={tens} fill={withAlpha(c.lineStrong, TEN_ALPHA)} /> : null}
            {settled ? <Path d={settled} fill={c.accent} /> : null}
            {/* The round just finished, fading as the next begins */}
            {lit === 1 && count > 1 ? <AnimatedPath d={all} fill={c.accent} animatedProps={leavingProps} /> : null}
            {newest ? (
              <>
                <AnimatedCircle cx={newest.x} cy={newest.y} r={newestR} fill="none" stroke={c.accent} strokeWidth={BORDER} opacity={0} animatedProps={lightProps} />
                <AnimatedCircle cx={newest.x} cy={newest.y} r={newestR} fill={c.accent} animatedProps={newestProps} />
              </>
            ) : null}
            {rounds > 1 ? <Rounds rounds={rounds} full={full} share={share} /> : null}
          </Svg>
        </Animated.View>
        <View style={styles.centre} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden aria-hidden>
          {arabicText ? (
            <Text variant="arabicInline" color="inkMuted" align="center" maxFontSizeMultiplier={MAX_TEXT_SCALE}>
              {arabicText}
            </Text>
          ) : null}
          <Text variant="display" tabular align="center" testID="dhikr-count" maxFontSizeMultiplier={MAX_TEXT_SCALE}>
            {countText(count)}
          </Text>
          <Text variant="caption" color="inkMuted" align="center" maxFontSizeMultiplier={MAX_TEXT_SCALE}>
            {roundsCaption(count, goal)}
          </Text>
        </View>
      </Pressable>
    </View>
  );
}

/** The hundreds: a point each, or one line filling up when there are too many to tell apart. */
function Rounds({ rounds, full, share }: { rounds: number; full: number; share: number }) {
  const c = useTheme().colors;
  if (rounds > MAX_ROUND_POINTS) {
    return (
      <>
        <Path d={ROUNDS_PATH} fill="none" stroke={c.line} strokeWidth={ROUNDS_LINE} testID="dhikr-rounds-line" />
        {share > 0 ? (
          <Path d={ROUNDS_PATH} fill="none" stroke={c.presence3} strokeWidth={ROUNDS_LINE} strokeLinecap="round" strokeDasharray={[ROUNDS_LENGTH, ROUNDS_LENGTH]} strokeDashoffset={ROUNDS_LENGTH * (1 - share)} />
        ) : null}
      </>
    );
  }
  const at = pointsAround(COUNTER_SIZE, ROUNDS_INSET, rounds);
  const r = () => ROUND_POINT / 2;
  return (
    <>
      <Path d={dots(at, r, full, rounds)} fill={c.line} testID="dhikr-rounds" />
      <Path d={dots(at, r, 0, full)} fill={c.presence3} />
    </>
  );
}

const useStyles = makeStyles((t) => {
  const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;
  return {
    box: { alignSelf: 'center', width: COUNTER_SIZE, height: COUNTER_SIZE },
    circle: {
      width: COUNTER_SIZE,
      height: COUNTER_SIZE,
      borderRadius: t.radius.full,
      backgroundColor: t.colors.surfaceRaised,
      borderWidth: BORDER,
      borderColor: t.colors.line,
      boxShadow: t.shadows.raised,
    },
    pressed: { backgroundColor: t.colors.surfaceSunken },
    given: { transform: [{ scale: PRESS_SCALE }] },
    full: { ...fill, borderRadius: t.radius.full, borderWidth: 2, borderColor: t.colors.accent },
    ring: { position: 'absolute', top: -BORDER, left: -BORDER, width: COUNTER_SIZE, height: COUNTER_SIZE },
    centre: { ...fill, alignItems: 'center', justifyContent: 'center', gap: t.space[1], paddingHorizontal: t.space[12] },
  };
});
