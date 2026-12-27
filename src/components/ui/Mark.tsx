import { useEffect, useRef, useState } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { ariaChecked, spacePresses } from '@/components/web/aria';
import { isHovered } from '@/components/web/hover';
import { makeStyles, size as sizes, useTheme, type Theme } from '@/theme';
import { decorativeSvgProps } from '@/utils/a11y';
import { withAlpha } from '@/utils/color';
import { haptics } from '@/utils/haptics';
import { Icon } from './Icon';
import { iconPaths } from './icons.generated';
import { tilesAround } from './tiles';

/**
 * How a circle looks:
 *
 * - open: can be marked. A clear ring.
 * - due: can be marked, and it's the one for now. The ring in accent.
 * - done: a filled circle with a check.
 * - later: done, after its time. A soft fill with a clock.
 * - missed: not done, said honestly and quietly. A sunken circle with a dash.
 * - upcoming: not yet. A small dot, so it never looks like something to press.
 */
export type MarkState = 'open' | 'due' | 'done' | 'later' | 'missed' | 'upcoming';

export interface MarkProps {
  state: MarkState;
  /**
   * How much of an amount is done, 0 to 1 (33 of 100 dhikr, 3 of 5 verses): the
   * ring fills with accent as it grows. For an open or due circle; at 1 the
   * state is done.
   */
  progress?: number;
  /** A faint check inside an open circle: the mouse is over it (web). */
  hint?: boolean;
  /** Held down: the circle gives a little. */
  pressed?: boolean;
  /** A prayer: the light that leaves its circle has gold in it, and takes a little longer. */
  sacred?: boolean;
}

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** The circle; its target is always target-min (48). */
export const MARK_SIZE = 30;
const RING = 2;
const UPCOMING_DOT = 10;
const UPCOMING_RING = 1.5;
const CHECK_SIZE = 18;
const CHECK_STROKE = 2.25;
// The check's own length on the 24 grid ("M5 12.5l4.5 4.5L19 7.5"), a little over so no gap shows
const CHECK_LENGTH = 21;
// The part-filled ring: over the circle's own ring, a little thicker, clockwise from the top
const PART_STROKE = 3;
const PART_R = (MARK_SIZE - PART_STROKE) / 2;
const PART_LENGTH = 2 * Math.PI * PART_R;
const PART_PATH = `M${MARK_SIZE / 2} ${PART_STROKE / 2}a${PART_R} ${PART_R} 0 0 1 0 ${PART_R * 2}a${PART_R} ${PART_R} 0 0 1 0 ${-PART_R * 2}`;
const DASH = 10;
const PRESS_SCALE = 0.9;
// Marking: the fill grows with a small settle, the check is drawn a beat after, and a few small tiles
// open round the circle and are gone: the app's own small joy, in place of confetti. Once, never looping.
const FILL_MS = 260;
const FILL_EASE = Easing.bezier(0.3, 1.5, 0.5, 1);
const CHECK_DELAY_MS = 80;
const CHECK_MS = 220;
const TILES_BOX = 64;
const TILES = tilesAround(8, 18.5, 26, 4.6);
const PRAYER_TILES = tilesAround(5, 18.5, 27.5, 5);
const PRAYER_GOLD = tilesAround(5, 19, 25, 3.6, 0.5);
const TILES_MS = 620;
const PRAYER_TILES_MS = 860;
const TILES_FROM = 0.62;
const TILES_TO = 1.14;
const TILES_TURN = 14;
/** They are whole until here, then fade. */
const TILES_HOLD = 0.35;
const EASE_OUT = Easing.bezier(0, 0, 0.3, 1);
// A dot for a prayer that hasn't come yet: there, but quieter than a ring you can press
const UPCOMING_ALPHA = 0.55;

/** The outline of something that hasn't come yet, here and on the day arc. */
export function upcomingRing(theme: Theme): string {
  return withAlpha(theme.colors.lineStrong, UPCOMING_ALPHA);
}

/** The circle that says whether something is done. Draws only; MarkButton makes it pressable. */
export function Mark({ state, progress = 0, hint = false, pressed = false, sacred = false }: MarkProps) {
  const theme = useTheme();
  const styles = useStyles();
  const c = theme.colors;
  const done = state === 'done';
  const was = useRef(done);
  const fill = useSharedValue(done ? 1 : 0);
  const check = useSharedValue(done ? 1 : 0);
  // Marked, on time or later: a prayer made up is as welcome as any other
  const marked = done || state === 'later';
  const wasMarked = useRef(marked);
  const [blooms, setBlooms] = useState(0);
  useEffect(() => {
    if (marked && !wasMarked.current && !theme.reduceMotion) setBlooms((n) => n + 1);
    wasMarked.current = marked;
  }, [marked, theme.reduceMotion]);

  useEffect(() => {
    if (was.current === done) return;
    was.current = done;
    if (theme.reduceMotion) {
      fill.value = done ? 1 : 0;
      check.value = done ? 1 : 0;
      return;
    }
    if (done) {
      fill.value = withTiming(1, { duration: FILL_MS, easing: FILL_EASE });
      check.value = withDelay(CHECK_DELAY_MS, withTiming(1, { duration: CHECK_MS, easing: theme.easing.standard }));
    } else {
      check.value = 0;
      fill.value = withTiming(0, { duration: theme.duration.fast, easing: theme.easing.standard });
    }
  }, [done, theme, fill, check]);

  const part = state === 'open' || state === 'due' ? Math.max(0, Math.min(1, progress)) : 0;
  const drawn = useSharedValue(part);
  useEffect(() => {
    drawn.value = theme.reduceMotion || part < drawn.value ? part : withTiming(part, { duration: theme.duration.slow, easing: theme.easing.standard });
  }, [part, theme, drawn]);
  const partProps = useAnimatedProps(() => ({ strokeDashoffset: PART_LENGTH * (1 - drawn.value) }));

  const fillStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, fill.value * 2), transform: [{ scale: fill.value }] }));
  const checkProps = useAnimatedProps(() => ({ strokeDashoffset: CHECK_LENGTH * (1 - check.value), strokeOpacity: check.value > 0 ? 1 : 0 }));

  if (state === 'upcoming') {
    return (
      <View style={styles.box} testID="mark-upcoming">
        <View style={[styles.dot, { borderColor: upcomingRing(theme) }]} />
      </View>
    );
  }

  return (
    <View style={[styles.box, pressed && !theme.reduceMotion && styles.pressed]} testID={`mark-${state}`}>
      {blooms > 0 && marked ? <Bloom key={blooms} sacred={sacred} /> : null}
      <View style={[styles.ring, styles[state]]} />
      <Animated.View style={[styles.fill, fillStyle]} />
      {part > 0 ? (
        <Svg width={MARK_SIZE} height={MARK_SIZE} viewBox={`0 0 ${MARK_SIZE} ${MARK_SIZE}`} fill="none" style={styles.part} testID="mark-part" {...decorativeSvgProps}>
          <AnimatedPath d={PART_PATH} stroke={c.accent} strokeWidth={PART_STROKE} strokeLinecap="round" strokeDasharray={PART_LENGTH} animatedProps={partProps} />
        </Svg>
      ) : null}
      {done || hint ? (
        // In a View of its own, so the web paints it over the fill
        <View style={styles.check}>
          <Svg width={CHECK_SIZE} height={CHECK_SIZE} viewBox="0 0 24 24" fill="none" {...decorativeSvgProps}>
            {done ? (
              <AnimatedPath
                d={iconPaths.check}
                stroke={c.onAccent}
                strokeWidth={CHECK_STROKE}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={CHECK_LENGTH}
                animatedProps={checkProps}
              />
            ) : (
              <Path d={iconPaths.check} stroke={c.accent} strokeWidth={CHECK_STROKE} strokeLinecap="round" strokeLinejoin="round" opacity={UPCOMING_ALPHA} />
            )}
          </Svg>
        </View>
      ) : state === 'later' ? (
        <View style={styles.check}>
          <Icon name="clock" size={sizes.iconSm} color="accentInk" />
        </View>
      ) : state === 'missed' ? (
        <View style={styles.dash} />
      ) : null}
    </View>
  );
}

/** The small tiles that open round a circle as it is marked. It takes itself away when it's over. */
function Bloom({ sacred }: { sacred: boolean }) {
  const c = useTheme().colors;
  const styles = useStyles();
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withTiming(1, { duration: sacred ? PRAYER_TILES_MS : TILES_MS, easing: EASE_OUT });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const style = useAnimatedStyle(() => ({
    opacity: t.value < TILES_HOLD ? 1 : (1 - t.value) / (1 - TILES_HOLD),
    transform: [{ scale: TILES_FROM + (TILES_TO - TILES_FROM) * t.value }, { rotate: `${TILES_TURN * (t.value - 1)}deg` }],
  }));
  return (
    <Animated.View pointerEvents="none" style={[styles.tiles, style]} testID="mark-tiles">
      <Svg width={TILES_BOX} height={TILES_BOX} viewBox={`${-TILES_BOX / 2} ${-TILES_BOX / 2} ${TILES_BOX} ${TILES_BOX}`} {...decorativeSvgProps}>
        <Path d={sacred ? PRAYER_TILES : TILES} fill={sacred ? c.accent : c.presence3} />
        {sacred ? <Path d={PRAYER_GOLD} fill={c.dawn} /> : null}
      </Svg>
    </Animated.View>
  );
}

export interface MarkButtonProps {
  state: MarkState;
  /** How much of an amount is done, 0 to 1 (Mark's `progress`). Say it in the label too. */
  progress?: number;
  /** What it marks and where it stands, e.g. "Dhuhr, prayed". Whether it's marked is said by the checkbox itself. */
  label: string;
  hint?: string;
  onPress: () => void;
  disabled?: boolean;
  /** A prayer (Mark's `sacred`). */
  sacred?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * The circle you press to mark something done, and press again to take it
 * back. Always 48 to touch, whatever it draws; a light tap in the hand when it
 * marks (haptics.mark), nothing when it clears.
 */
export function MarkButton({ state, progress, label, hint, onPress, disabled = false, sacred, style, testID }: MarkButtonProps) {
  const styles = useStyles();
  const marked = state === 'done' || state === 'later';
  const off = disabled || state === 'upcoming';
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked: marked, disabled: off }}
      {...ariaChecked(marked)}
      {...spacePresses(off)}
      disabled={off}
      testID={testID}
      onPress={() => {
        if (!marked) haptics.mark();
        onPress();
      }}
      style={[styles.target, style]}
    >
      {(s) => <Mark state={state} progress={progress} sacred={sacred} pressed={s.pressed} hint={!off && isHovered(s) && (state === 'open' || state === 'due')} />}
    </Pressable>
  );
}

const useStyles = makeStyles((t) => {
  const circle = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: t.radius.full } as const;
  return {
    target: { width: t.size.targetMin, height: t.size.targetMin, alignItems: 'center', justifyContent: 'center' },
    box: { width: MARK_SIZE, height: MARK_SIZE, alignItems: 'center', justifyContent: 'center' },
    pressed: { transform: [{ scale: PRESS_SCALE }] },
    dot: { width: UPCOMING_DOT, height: UPCOMING_DOT, borderRadius: t.radius.full, borderWidth: UPCOMING_RING },
    ring: { ...circle, borderWidth: RING, borderColor: t.colors.lineStrong },
    open: { backgroundColor: t.colors.surfaceRaised },
    due: { backgroundColor: t.colors.surfaceRaised, borderColor: t.colors.accent },
    done: { borderColor: t.colors.accent },
    later: { backgroundColor: t.colors.accentSoft, borderColor: t.colors.accent },
    missed: { backgroundColor: t.colors.surfaceSunken, borderColor: t.colors.surfaceSunken },
    part: { position: 'absolute', top: 0, left: 0 },
    fill: { ...circle, backgroundColor: t.colors.accent },
    tiles: { position: 'absolute', top: (MARK_SIZE - TILES_BOX) / 2, left: (MARK_SIZE - TILES_BOX) / 2, width: TILES_BOX, height: TILES_BOX },
    check: { zIndex: 1 },
    dash: { width: DASH, height: RING, borderRadius: 1, backgroundColor: t.colors.inkMuted },
  };
});
