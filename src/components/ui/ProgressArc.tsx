import { useEffect } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { makeStyles, typeStyles, useTheme } from '@/theme';
import { decorativeSvgProps } from '@/utils/a11y';
import { Text } from './Text';

export interface ProgressArcProps {
  value: number;
  max: number;
  /** Small text above the figure: "Juz". */
  caption?: string;
  /** The figure; defaults to "value/max". */
  center?: string;
  /** Overline below the arc: "Khatm this Ramadan". */
  label?: string;
  /** Spoken text; defaults to "label: 12 of 30" (or the caption in place of the label). */
  ariaLabel?: string;
  style?: StyleProp<ViewStyle>;
}

// From the web reference (.mh-arc): a 128×72 viewBox drawn at 168×94, a
// 52-radius half ring with 14-wide round strokes, the figure 36px from the top.
const VIEW_W = 128;
const VIEW_H = 72;
const DRAW_W = 168;
const DRAW_H = 94;
const R = 52;
const STROKE = 14;
const ARC = `M 12 64 A ${R} ${R} 0 0 1 116 64`;
const LENGTH = Math.PI * R;
const CENTER_TOP = 36;

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Spoken equivalent, e.g. "Khatm this Ramadan: 12 of 30". */
export function progressArcLabel({ value, max, caption, center, label, ariaLabel }: ProgressArcProps): string {
  if (ariaLabel) return ariaLabel;
  const top = max > 0 ? max : 1;
  const v = Math.max(0, Math.min(value || 0, top));
  const amount = center ?? `${v} of ${top}`;
  const name = label ?? caption;
  return name ? `${name}: ${amount}` : amount;
}

/**
 * A soft half ring for progress toward a goal the person set themselves.
 * The fill only ever moves forward on screen (a lower value jumps, never
 * runs backwards), and an incomplete arc is never coloured as a warning.
 */
export function ProgressArc(props: ProgressArcProps) {
  const { value, max, caption, center, label, style } = props;
  const theme = useTheme();
  const styles = useStyles();
  const top = max > 0 ? max : 1;
  const v = Math.max(0, Math.min(value || 0, top));
  const frac = v / top;

  const shown = useSharedValue(frac);
  useEffect(() => {
    if (theme.reduceMotion || frac <= shown.value) {
      shown.value = frac;
    } else {
      shown.value = withTiming(frac, { duration: theme.duration.slow, easing: theme.easing.standard });
    }
  }, [frac, shown, theme]);

  const fillProps = useAnimatedProps(() => ({
    strokeDashoffset: LENGTH * (1 - shown.value),
    // Round caps would leave a dot at zero; nothing is drawn until there is progress.
    strokeOpacity: shown.value > 0 ? 1 : 0,
  }));

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={progressArcLabel(props)} style={[styles.figure, style]}>
      <Svg width={DRAW_W} height={DRAW_H} viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} fill="none" {...decorativeSvgProps}>
        <Path d={ARC} stroke={theme.colors.surfaceSunken} strokeWidth={STROKE} strokeLinecap="round" />
        <AnimatedPath
          d={ARC}
          stroke={theme.colors.accent}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={[LENGTH, LENGTH]}
          animatedProps={fillProps}
        />
      </Svg>
      <View style={styles.center}>
        {caption ? (
          <Text variant="caption" color="inkMuted" align="center">
            {caption}
          </Text>
        ) : null}
        <Text variant="label" tabular align="center" style={styles.value}>
          {center ?? `${v}/${top}`}
        </Text>
      </View>
      {label ? (
        <Text variant="overline" color="inkMuted" align="center" style={styles.label}>
          {label}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  figure: { alignSelf: 'flex-start', alignItems: 'center' },
  center: { position: 'absolute', top: CENTER_TOP, start: 0, end: 0, alignItems: 'center' },
  // .mh-arc__value: sans 24/30 at 500 (title-2's size in the interface face).
  value: { fontSize: typeStyles.title2.fontSize, lineHeight: typeStyles.title2.lineHeight },
  label: { marginTop: t.space[3] },
}));
