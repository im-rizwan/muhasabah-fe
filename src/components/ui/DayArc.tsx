import { useEffect } from 'react';
import { View, useWindowDimensions } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { useInFront } from '@/components/motion/useInFront';
import { makeStyles, useTheme, type Theme } from '@/theme';
import { decorativeSvgProps } from '@/utils/a11y';
import { upcomingRing } from './Mark';
import { PRAYER_STATUS_SPOKEN, type PrayerStatus } from './PrayerLog';
import { Text } from './Text';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export interface DayArcPrayer {
  name: string;
  /** 0–1 along the day from Fajr to Isha, from real prayer times so the spacing is honest. */
  at: number;
  status: PrayerStatus;
}

export interface DayArcProps {
  prayers: DayArcPrayer[];
  /** 0–1 along the day. */
  now: number;
  /** A serif line inside the arc, usually the next prayer: "Asr at 3:42 PM". Never seconds. */
  title?: string;
  /** A quiet line under it: "in 1 h 42 min". */
  note?: string;
  /** A second quiet line: what comes after the prayer that waits, "Fajr tomorrow at 5:12 AM". */
  then?: string;
  /** Accessible description. Defaults to the title, the note and each prayer's state. */
  ariaLabel?: string;
}

// All geometry from the web reference (DayArc in bundle.js, .mh-dayarc in bundle.css).
const VIEW_W = 340;
const VIEW_H = 116;
const ARC = 'M20 104 A150 84 0 0 1 320 104';
const HORIZON_Y = 104.5;
const MARK_R = 6.5;
const NOW_R = 7;
const NOW_STROKE = 3;
const MARK_STROKE = 1.5;
const TRACK_STROKE = 1.5;
const DONE_STROKE = 2.5;
const TRACK_DASH = '2 6';
const TRACK_OPACITY = 0.7;
// mh-pulse: a ring from scale 1 at 0.6 opacity to scale 2.2 at 0, 2.8s ease-out, forever.
const PULSE_MS = 2800;
const PULSE_SCALE = 2.2;
const PULSE_OPACITY = 0.6;
const EASE_OUT = Easing.bezier(0, 0, 0.58, 1);
// The words sit inside the arc, just above the horizon. Past this text size they no longer fit
// there, so they move under it.
const CENTER_BOTTOM = '9%';
const INSIDE_UP_TO = 1.3;

const clamp01 = (n: number) => Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0));

/** A point on the sun's path for t in 0–1. */
export function arcPoint(t: number): [number, number] {
  const x = 20 + 300 * clamp01(t);
  const u = (x - 170) / 150;
  return [x, 104 - 84 * Math.sqrt(Math.max(0, 1 - u * u))];
}

function markColors(theme: Theme, status: PrayerStatus) {
  const c = theme.colors;
  switch (status) {
    case 'prayed':
      return { fill: c.accent, stroke: c.accent };
    case 'later':
    case 'madeUp':
      return { fill: c.accentSoft, stroke: c.accent };
    case 'open':
    case 'missed':
      // A passed, unlogged prayer is never coloured as a warning.
      return { fill: c.surface, stroke: c.lineStrong };
    case 'upcoming':
    default:
      return { fill: c.surface, stroke: upcomingRing(theme) };
  }
}

/**
 * The day as the sun's path from Fajr to Isha, with the five prayers as marks
 * on it and a softly pulsing dawn dot for now. It sits over the PrayerLog in
 * the same card: the arc shows the shape of the day, the rows under it name
 * the prayers and are where you act. One image to assistive tech; the pulse
 * stops under reduced motion.
 */
export function DayArc({ prayers, now, title, note, then, ariaLabel }: DayArcProps) {
  const theme = useTheme();
  const styles = useStyles();
  const c = theme.colors;
  const t = clamp01(now);
  const [nx, ny] = arcPoint(t);
  const { fontScale } = useWindowDimensions();
  const inside = fontScale <= INSIDE_UP_TO;
  const label =
    ariaLabel ??
    [[title, note, then].filter(Boolean).join(', '), ...prayers.map((p) => `${p.name}, ${PRAYER_STATUS_SPOKEN[p.status]}`)].filter(Boolean).join('. ');
  const words =
    title || note ? (
      <View style={inside ? styles.center : styles.under} pointerEvents="none">
        {title ? (
          <Text variant="title2" align="center">
            {title}
          </Text>
        ) : null}
        {note ? (
          <Text variant="caption" color="inkMuted" align="center" tabular>
            {note}
          </Text>
        ) : null}
        {then ? (
          <Text variant="caption" color="inkMuted" align="center" tabular>
            {then}
          </Text>
        ) : null}
      </View>
    ) : null;

  return (
    <View style={styles.arc} accessible accessibilityRole="image" accessibilityLabel={label}>
      <View style={styles.stage}>
        <Svg width="100%" height="100%" viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} {...decorativeSvgProps}>
          <Path
            d={ARC}
            fill="none"
            stroke={c.lineStrong}
            strokeWidth={TRACK_STROKE}
            strokeDasharray={TRACK_DASH}
            strokeLinecap="round"
            opacity={TRACK_OPACITY}
          />
          {t > 0 ? (
            <Path
              testID="dayarc-done"
              d={`M20 104 A150 84 0 0 1 ${nx.toFixed(1)} ${ny.toFixed(1)}`}
              fill="none"
              stroke={c.accent}
              strokeWidth={DONE_STROKE}
              strokeLinecap="round"
            />
          ) : null}
          <Line x1={4} y1={HORIZON_Y} x2={336} y2={HORIZON_Y} stroke={c.line} strokeWidth={1} />
          {prayers.map((p, i) => {
            const [x, y] = arcPoint(p.at);
            const m = markColors(theme, p.status);
            return <Circle key={i} cx={x} cy={y} r={MARK_R} fill={m.fill} stroke={m.stroke} strokeWidth={MARK_STROKE} />;
          })}
          {theme.reduceMotion ? null : <Pulse cx={nx} cy={ny} color={c.dawn} />}
          <Circle cx={nx} cy={ny} r={NOW_R} fill={c.dawn} stroke={c.surface} strokeWidth={NOW_STROKE} />
        </Svg>
        {inside ? words : null}
      </View>
      {inside ? null : words}
    </View>
  );
}

function Pulse({ cx, cy, color }: { cx: number; cy: number; color: string }) {
  const progress = useSharedValue(0);
  const inFront = useInFront();
  useEffect(() => {
    progress.value = 0;
    if (!inFront) return undefined;
    progress.value = withRepeat(withTiming(1, { duration: PULSE_MS, easing: EASE_OUT }), -1, false);
    return () => cancelAnimation(progress);
  }, [progress, inFront]);
  const props = useAnimatedProps(() => ({
    r: NOW_R * (1 + (PULSE_SCALE - 1) * progress.value),
    opacity: PULSE_OPACITY * (1 - progress.value),
  }));
  return (
    <AnimatedCircle
      testID="dayarc-pulse"
      cx={cx}
      cy={cy}
      r={NOW_R}
      fill="none"
      stroke={color}
      strokeWidth={MARK_STROKE}
      animatedProps={props}
    />
  );
}

// In a wide card the arc stays this size, centred, so it never grows into a dome
const MAX_WIDTH = 360;

const useStyles = makeStyles((t) => ({
  // The sun's path runs left to right in every layout; the words inside keep their own direction.
  arc: { alignSelf: 'center', width: '100%', maxWidth: MAX_WIDTH, gap: t.space[2], direction: 'ltr' },
  stage: { width: '100%', aspectRatio: VIEW_W / VIEW_H },
  center: { position: 'absolute', left: 0, right: 0, bottom: CENTER_BOTTOM, alignItems: 'center' },
  under: { alignItems: 'center' },
}));
