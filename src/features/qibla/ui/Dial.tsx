import { memo, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { Text } from '@/components/ui/Text';
import { makeStyles, useTheme } from '@/theme';
import { decorativeSvgProps } from '@/utils/a11y';

/** The dial is drawn on this grid: a circle of 138 in the middle of 330, with room for the arch that stands on it. */
const GRID = 330;
const C = GRID / 2;
const R = 138;
const POINTER = 24;
const ARCH = 1.5;
const LETTER = 40;

const spoke = (degrees: number, from: number, to: number) => {
  const a = ((degrees - 90) * Math.PI) / 180;
  const at = (r: number) => `${(C + r * Math.cos(a)).toFixed(2)} ${(C + r * Math.sin(a)).toFixed(2)}`;
  return `M${at(from)}L${at(to)}`;
};
const TENS = Array.from({ length: 36 }, (_, i) => i * 10);
const FINE = TENS.map((d) => spoke(d, R, R - 8)).join('');
const FINE_WITHOUT_QUARTERS = TENS.filter((d) => d % 90).map((d) => spoke(d, R, R - 8)).join('');
const QUARTERS = [0, 90, 180, 270].map((d) => spoke(d, R, R - 14)).join('');
const LETTERS = [['N', 0], ['E', 90], ['S', 180], ['W', 270]] as const;

export interface DialProps {
  /** Where the top of the phone points; the dial turns the other way under it. */
  heading: SharedValue<number>;
  /** Null: no arch, no letters and no pointer. The compass isn't one to follow. */
  bearing: number | null;
  facing: boolean;
  /** Width and height in points, the pointer above not counted. */
  size: number;
  /** In the middle, upright. */
  children?: ReactNode;
}

/** The dial that turns with the phone. Everything it shows is said in words by the screen, so it says nothing itself. */
export const Dial = memo(function Dial({ heading, bearing, facing, size, children }: DialProps) {
  const theme = useTheme();
  const styles = useStyles();
  const c = theme.colors;
  const sure = bearing !== null;
  const turned = useAnimatedStyle(() => ({ transform: [{ rotate: `${sure ? -heading.value : 0}deg` }] }));
  const scale = size / GRID;
  return (
    <View aria-hidden style={{ width: size, height: size + POINTER }}>
      <View style={styles.pointer}>
        {sure ? (
          <Svg width={22} height={16} viewBox="0 0 22 16">
            <Path d="M11 16L22 0H0z" fill={c.ink} />
          </Svg>
        ) : null}
      </View>
      <Animated.View style={[{ width: size, height: size }, !sure && styles.unsure, turned]} testID="qibla-dial">
        <Svg width={size} height={size} viewBox={`0 0 ${GRID} ${GRID}`}>
          <Circle cx={C} cy={C} r={R} fill={facing ? c.accentSoft : c.surface} stroke={facing ? c.accent : c.line} strokeWidth={facing ? 3 : 1.5} />
          <Path d={sure ? FINE_WITHOUT_QUARTERS : FINE} stroke={c.lineStrong} strokeWidth={1} />
          {sure ? (
            <>
              <Path d={QUARTERS} stroke={c.lineStrong} strokeWidth={1.8} />
              <G transform={`rotate(${bearing.toFixed(2)} ${C} ${C}) translate(${C - 14 * ARCH} ${C - R - 15 * ARCH}) scale(${ARCH})`}>
                <Path d="M2 30V14a12 12 0 0 1 24 0v16z" fill={c.accent} stroke={c.accent} strokeWidth={1.5} />
                <Path d="M9 30V17a5 5 0 0 1 10 0v13z" fill={c.surface} />
              </G>
            </>
          ) : null}
        </Svg>
        {sure ? LETTERS.map(([letter, at]) => <Letter key={letter} letter={letter} at={at} bearing={bearing} heading={heading} scale={scale} />) : null}
      </Animated.View>
      <View style={[styles.middle, { top: POINTER, width: size, height: size }]}>{children}</View>
    </View>
  );
});

/** A letter goes round with the dial and stays upright. Beside the arch it stands further in. */
function Letter({ letter, at, bearing, heading, scale }: { letter: string; at: number; bearing: number; heading: SharedValue<number>; scale: number }) {
  const styles = useStyles();
  const upright = useAnimatedStyle(() => ({ transform: [{ rotate: `${heading.value}deg` }] }));
  const beside = Math.abs(((at - bearing + 540) % 360) - 180) < 16;
  const r = R - (beside ? 48 : 30);
  const a = ((at - 90) * Math.PI) / 180;
  const place = { left: (C + r * Math.cos(a)) * scale - LETTER / 2, top: (C + r * Math.sin(a)) * scale - LETTER / 2 };
  return (
    <Animated.View style={[styles.letter, place, upright]}>
      <Text variant="label" weight={600} color={letter === 'N' ? 'ink' : 'inkMuted'} maxFontSizeMultiplier={1.4}>
        {letter}
      </Text>
    </Animated.View>
  );
}

/** The arch by itself, for the direction in words. */
export function Arch({ size = 57 }: { size?: number }) {
  const theme = useTheme();
  return (
    <Svg width={size} height={size * (32 / 28)} viewBox="0 0 28 32" {...decorativeSvgProps}>
      <Path d="M2 31V14a12 12 0 0 1 24 0v17z" fill={theme.colors.accent} />
      <Path d="M9 31V17a5 5 0 0 1 10 0v14z" fill={theme.colors.canvas} />
    </Svg>
  );
}

const useStyles = makeStyles(() => ({
  pointer: { height: POINTER, alignItems: 'center' },
  unsure: { opacity: 0.38 },
  middle: { position: 'absolute', left: 0, alignItems: 'center', justifyContent: 'center' },
  letter: { position: 'absolute', width: LETTER, height: LETTER, alignItems: 'center', justifyContent: 'center' },
}));
