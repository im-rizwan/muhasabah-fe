import { memo, type ReactNode } from 'react';
import { Platform } from 'react-native';
import Animated, { useAnimatedProps, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';
import { duration, useTheme, type ColorName } from '@/theme';
import { decorativeSvgProps } from '@/utils/a11y';
import { alternate, useAmbientClock } from '../motion/ambient';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedRect = Animated.createAnimatedComponent(Rect);
const AnimatedG = Animated.createAnimatedComponent(G);

export type MotifVariant = 'dawn' | 'day' | 'dusk' | 'night' | 'return';

export interface MotifProps {
  variant?: MotifVariant;
  /** Height in points; width fills the container. Default 160. */
  height?: number;
  /** center for empty states and welcome; end (default) for headers. */
  align?: 'center' | 'end';
  /** The colour behind the motif, used to cut the crescent moon. */
  ground?: 'canvas' | 'surface' | 'raised';
  /** Hold still regardless of the system setting. */
  animated?: boolean;
}

// All geometry and timing from the web reference (Motif in bundle.js,
// .mh-motif and the mh-* keyframes in bundle.css).
const ORBIT = 'M24 200 A156 150 0 0 1 336 200';
const SUN: Record<Exclude<MotifVariant, 'return'>, [number, number, number]> = {
  dawn: [118, 150, 16],
  day: [170, 52, 15],
  dusk: [118, 96, 16],
  night: [120, 58, 15],
};
const STARS: [number, number][] = [[60, 40], [86, 82], [176, 30], [40, 96]];
const DOTS = [
  [1, 2, 1, 3],
  [2, 1, 3, 2],
  [1, 3, 2, 1],
];
const DOT_X0 = 24;
const DOT_Y0 = 150;
const DOT_STEP = 14;
const BREATHE_SCALE = 0.018; // mh-breathe: scale(1) -> scale(1.018), from the bottom
const DRIFT_Y = -5; // mh-drift: translateY(0) -> -5px
const BREATHE_MS = duration.ambient;
const DRIFT_MS = duration.ambient * 1.4;
const TWINKLE_MS = 3600;
const STEP_MS = 2500;
const TWINKLE_FROM = 0.5; // mh-twinkle: opacity 0.5 -> 1
const PRESENCE: ColorName[] = ['presence0', 'presence1', 'presence2', 'presence3', 'presence4'];

/** An arch (x, width, top of the straight sides, radius) scaled by s about its bottom centre. */
function archPath(x: number, width: number, top: number, r: number, s: number, closed: boolean): string {
  'worklet';
  const cx = x + width / 2;
  const left = cx - (width / 2) * s;
  const yTop = 200 - (200 - top) * s;
  const rr = r * s;
  const w = width * s;
  const legs = (200 - top) * s;
  return closed
    ? `M${left} 200V${yTop}a${rr} ${rr} 0 0 1 ${w} 0v${legs}z`
    : `M${left} 200V${yTop}a${rr} ${rr} 0 0 1 ${w} 0v${legs}`;
}

/**
 * The quiet illustration of the brand: an arch on a horizon under the day's
 * light, with small presence squares. Decorative and hidden from assistive
 * tech. Ambient motion stops under reduced motion.
 */
export const Motif = memo(function Motif({ variant = 'day', height = 160, align = 'end', ground = 'canvas', animated = true }: MotifProps) {
  const theme = useTheme();
  const c = theme.colors;
  const moving = animated && !theme.reduceMotion;
  const clock = useAmbientClock(moving);
  const groundColor = ground === 'surface' ? c.surface : ground === 'raised' ? c.surfaceRaised : c.canvas;

  return (
    <Svg
      width="100%"
      height={height}
      viewBox="0 0 360 200"
      preserveAspectRatio={align === 'center' ? 'xMidYMax meet' : 'xMaxYMax meet'}
      {...decorativeSvgProps}
    >
      <Path d={ORBIT} fill="none" stroke={c.lineStrong} strokeWidth={1} strokeDasharray="1 7" strokeLinecap="round" opacity={0.55} />
      {variant === 'return' ? (
        <>
          <BreathingArch clock={clock} moving={moving} x={176} width={124} top={100} r={62} fill={c.accentSoft} />
          <Path d="M202 200V114a36 36 0 0 1 72 0v86" fill="none" stroke={c.accent} strokeWidth={1.5} opacity={0.45} />
          <Drifting clock={clock} moving={moving}>
            <Circle cx={238} cy={122} r={12} fill={c.dawn} />
          </Drifting>
          {[0, 1, 2, 3, 4].map((i) => (
            <Twinkle
              key={i}
              clock={clock}
              moving={moving}
              periodMs={STEP_MS}
              delayMs={i * 500}
              x={28 + i * 28}
              y={186}
              size={12}
              rx={3}
              fill={c[PRESENCE[i < 4 ? i + 1 : 4]!]}
            />
          ))}
        </>
      ) : (
        <>
          <BreathingArch clock={clock} moving={moving} x={214} width={120} top={100} r={60} fill={c.accentSoft} />
          <Path d="M240 200V118a34 34 0 0 1 68 0v82" fill="none" stroke={c.accent} strokeWidth={1.5} opacity={0.45} />
          <Path d="M150 200V144a24 24 0 0 1 48 0v56z" fill={c.presence1} />
          {variant === 'night' ? (
            <>
              <Drifting clock={clock} moving={moving}>
                <Circle cx={SUN.night[0]} cy={SUN.night[1]} r={SUN.night[2]} fill={c.dawn} />
                <Circle cx={SUN.night[0] + 7} cy={SUN.night[1] - 5} r={SUN.night[2] - 1} fill={groundColor} />
              </Drifting>
              {STARS.map(([x, y], i) => (
                <Star key={i} clock={clock} moving={moving} delayMs={i * 900} x={x} y={y} fill={c.dawn} />
              ))}
            </>
          ) : (
            <Drifting clock={clock} moving={moving}>
              <Circle cx={SUN[variant][0]} cy={SUN[variant][1]} r={SUN[variant][2]} fill={variant === 'day' ? c.presence2 : c.dawn} />
            </Drifting>
          )}
          {DOTS.flatMap((row, r) =>
            row.map((level, col) => (
              <Twinkle
                key={`${r}-${col}`}
                clock={clock}
                moving={moving}
                periodMs={TWINKLE_MS}
                delayMs={(r * 4 + col) * 450}
                x={DOT_X0 + col * DOT_STEP}
                y={DOT_Y0 + r * DOT_STEP}
                size={8}
                rx={2}
                fill={c[PRESENCE[level]!]}
              />
            ))
          )}
        </>
      )}
      <Line x1={0} y1={199.5} x2={360} y2={199.5} stroke={c.line} strokeWidth={1} />
    </Svg>
  );
});

interface AmbientProps {
  clock: SharedValue<number>;
  moving: boolean;
}

function BreathingArch({ clock, moving, x, width, top, r, fill }: AmbientProps & { x: number; width: number; top: number; r: number; fill: string }) {
  const props = useAnimatedProps(() => ({
    d: archPath(x, width, top, r, 1 + (moving ? alternate(clock.value, BREATHE_MS) : 0) * BREATHE_SCALE, true),
  }));
  return <AnimatedPath d={archPath(x, width, top, r, 1, true)} fill={fill} animatedProps={props} />;
}

function Drifting(props: AmbientProps & { children: ReactNode }) {
  // react-native-svg can't animate a group's translate on web; there the light holds still.
  return Platform.OS === 'web' ? <G>{props.children}</G> : <NativeDrifting {...props} />;
}

function NativeDrifting({ clock, moving, children }: AmbientProps & { children: ReactNode }) {
  const props = useAnimatedProps(() => ({
    translateY: moving ? alternate(clock.value, DRIFT_MS) * DRIFT_Y : 0,
  }));
  return <AnimatedG animatedProps={props}>{children}</AnimatedG>;
}

function Twinkle({ clock, moving, periodMs, delayMs, x, y, size, rx, fill }: AmbientProps & { periodMs: number; delayMs: number; x: number; y: number; size: number; rx: number; fill: string }) {
  const props = useAnimatedProps(() => ({
    opacity: moving ? TWINKLE_FROM + alternate(clock.value, periodMs, delayMs) * (1 - TWINKLE_FROM) : 1,
  }));
  return <AnimatedRect x={x} y={y} width={size} height={size} rx={rx} fill={fill} animatedProps={props} />;
}

function Star({ clock, moving, delayMs, x, y, fill }: AmbientProps & { delayMs: number; x: number; y: number; fill: string }) {
  const props = useAnimatedProps(() => ({
    opacity: moving ? TWINKLE_FROM + alternate(clock.value, TWINKLE_MS, delayMs) * (1 - TWINKLE_FROM) : 1,
  }));
  return <AnimatedCircle cx={x} cy={y} r={1.6} fill={fill} animatedProps={props} />;
}
