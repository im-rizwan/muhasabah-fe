import { useEffect, useRef, useState } from 'react';
import { Platform, View, useWindowDimensions } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { makeStyles, useTheme, type Theme } from '@/theme';
import { decorativeSvgProps } from '@/utils/a11y';
import { PRAYER_STATUS_SPOKEN, type PrayerStatus, upcomingRing } from './PrayerLog';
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
  /** Small tracked label above the title, e.g. "Next". */
  caption?: string;
  /** A serif line inside the arc, usually the next prayer: "Asr at 15:42". Never seconds. */
  title?: string;
  /** Accessible description. Defaults to the caption, title and each prayer's state. */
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
// .mh-dayarc__labels: 18px tall row (at least; it grows with the text size);
// labels at least 15% apart, the last at most 96%.
const LABELS_HEIGHT = 18;
const LABEL_GAP = 15;
const LABEL_MAX = 96;
// Labels are centred on their spot in a box this wide at the default text size,
// scaled with it (RN has no translateX(-50%)).
const LABEL_BOX = 72;
// The web's narrowest windows (320px): when spots 15% apart are closer than a
// name is wide, every other name drops to a second row and the "Next" over the
// title is left out, so nothing overlaps. Phones keep one row (their narrowest
// screens are wider than this in practice); a measure only runs on the web.
const STAGGERS = Platform.OS === 'web';
// About the widest name, Maghrib, at 12px
const NAME_SPACE = 40;
const ROW_STEP = 18;

/** Whether the names need two rows in a labels row this wide (web only; see STAGGERS). */
export function namesStagger(rowWidth: number, fontScale = 1): boolean {
  return STAGGERS && rowWidth > 0 && (rowWidth * LABEL_GAP) / 100 < NAME_SPACE * Math.max(1, fontScale);
}
// .mh-dayarc__center sits 14% up from the bottom of the stage.
const CENTER_BOTTOM = '14%';

const clamp01 = (n: number) => Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0));

/** A point on the sun's path for t in 0–1. */
export function arcPoint(t: number): [number, number] {
  const x = 20 + 300 * clamp01(t);
  const u = (x - 170) / 150;
  return [x, 104 - 84 * Math.sqrt(Math.max(0, 1 - u * u))];
}

/** Label positions in percent of the width, nudged apart so names never overlap. */
export function labelSpots(ts: number[]): number[] {
  const xs = ts.map((t) => (arcPoint(t)[0] / VIEW_W) * 100);
  for (let i = 1; i < xs.length; i++) if (xs[i]! - xs[i - 1]! < LABEL_GAP) xs[i] = xs[i - 1]! + LABEL_GAP;
  if (xs.length && xs[xs.length - 1]! > LABEL_MAX) {
    xs[xs.length - 1] = LABEL_MAX;
    for (let i = xs.length - 2; i >= 0; i--) if (xs[i + 1]! - xs[i]! < LABEL_GAP) xs[i] = xs[i + 1]! - LABEL_GAP;
  }
  return xs;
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
 * on it and a softly pulsing dawn dot for now. Pair it with PrayerLog: the arc
 * shows the shape of the day, the log is where you act. One image to
 * assistive tech; the pulse stops under reduced motion.
 */
export function DayArc({ prayers, now, caption, title, ariaLabel }: DayArcProps) {
  const theme = useTheme();
  const styles = useStyles();
  const c = theme.colors;
  const t = clamp01(now);
  const [nx, ny] = arcPoint(t);
  const spots = labelSpots(prayers.map((p) => p.at));
  // Large text: the label boxes widen with the font scale and the row takes the
  // tallest label's height, so names are neither cut off nor spill below.
  const { fontScale } = useWindowDimensions();
  const box = LABEL_BOX * Math.max(1, fontScale);
  const heights = useRef<number[]>([]);
  const [labelsHeight, setLabelsHeight] = useState(LABELS_HEIGHT);
  const [rowWidth, setRowWidth] = useState(0);
  const staggered = namesStagger(rowWidth, fontScale);
  const measured = (i: number, h: number) => {
    heights.current[i] = Math.ceil(h);
    setLabelsHeight(Math.max(LABELS_HEIGHT, ...heights.current.slice(0, prayers.length).filter(Number.isFinite)));
  };
  const label =
    ariaLabel ??
    [
      [caption, title].filter(Boolean).join(': '),
      ...prayers.map((p) => `${p.name}, ${PRAYER_STATUS_SPOKEN[p.status]}`),
    ]
      .filter(Boolean)
      .join('. ');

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
        {caption || title ? (
          <View style={styles.center} pointerEvents="none">
            {caption && !staggered ? (
              <Text variant="overline" color="inkMuted" align="center">
                {caption}
              </Text>
            ) : null}
            {title ? (
              <Text variant="title2" align="center">
                {title}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
      <View
        style={[styles.labels, { height: staggered ? labelsHeight + ROW_STEP * Math.max(1, fontScale) : labelsHeight }]}
        onLayout={STAGGERS ? (e) => setRowWidth(e.nativeEvent.layout.width) : undefined}
      >
        {prayers.map((p, i) => (
          <View
            key={i}
            style={[
              styles.labelBox,
              { left: `${spots[i]}%`, width: box, marginLeft: -box / 2 },
              staggered && i % 2 === 1 ? { top: ROW_STEP * Math.max(1, fontScale) } : null,
            ]}
            onLayout={(e) => measured(i, e.nativeEvent.layout.height)}
          >
            <Text
              variant="overline"
              weight={p.status === 'upcoming' ? 400 : 500}
              color={p.status === 'upcoming' ? 'inkMuted' : 'ink'}
              align="center"
              numberOfLines={1}
              style={styles.label}
            >
              {p.name}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function Pulse({ cx, cy, color }: { cx: number; cy: number; color: string }) {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = 0;
    progress.value = withRepeat(withTiming(1, { duration: PULSE_MS, easing: EASE_OUT }), -1, false);
    return () => cancelAnimation(progress);
  }, [progress]);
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

// On the web a single wide column (a window near 1024px) would blow the arc up
// to twice its phone size; past this width it stays centred at this size.
const WEB_MAX = 480;

const useStyles = makeStyles((t) => ({
  // The sun's path runs left to right in every layout: in RTL, React Native would
  // swap the labels' `left` while the SVG marks stay put, so names would sit under
  // the wrong marks. Text inside keeps its own direction.
  arc: {
    gap: t.space[2],
    direction: 'ltr',
    ...(Platform.OS === 'web' ? { alignSelf: 'center', width: '100%', maxWidth: WEB_MAX } : { alignSelf: 'stretch' }),
  },
  stage: { width: '100%', aspectRatio: VIEW_W / VIEW_H },
  center: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: CENTER_BOTTOM,
    alignItems: 'center',
    gap: 2,
  },
  labels: { minHeight: LABELS_HEIGHT },
  labelBox: { position: 'absolute', top: 0 },
  // .mh-dayarc__label: 12/16, not uppercase, no tracking.
  label: { textTransform: 'none', letterSpacing: 0 },
}));
