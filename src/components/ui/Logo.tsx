import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import { makeStyles, useTheme } from '@/theme';
import { Text } from './Text';

export interface LogoProps {
  /** The mark's height in px. Default 28; the name shows with it from 24 (design-system Logo). */
  size?: number;
  /** Show the name beside the mark. Default true; left out below 24px. */
  wordmark?: boolean;
  /** Both parts in one colour (the ink colour). */
  mono?: boolean;
  /** For screen readers. Default "Muhasabah". */
  label?: string;
  style?: StyleProp<ViewStyle>;
}

// design-system/logo/mark.svg: the reed (rotated 40°) and its stroke of ink, in this view box
const VIEW_BOX = '6.10 4.70 38.20 38.20';
const REED =
  'M22 3h4a1.5 1.5 0 0 1 1.5 1.5V32L21.5 41.5 20.5 30V4.5A1.5 1.5 0 0 1 22 3zM20.5 11.2h7v1.6h-7zM20.5 20.6h7v1.6h-7zM22.6 31.5h.8v6.6h-.8z';
const INK = 'M11 38.6C18 35 28 35.6 37 39.6C28 38.2 19 38.8 11 41.4Z';
const WORDMARK_FROM = 24;

/**
 * The Muhasabah logo (design-system README, Logo): the reed pen, the qalam,
 * and the stroke of ink it has just made, with the name in Newsreader 500. The
 * reed is `accent` and the stroke `dawn` in every theme, so it follows light,
 * dark and high contrast by itself. Never near sacred text, never inside a
 * Motif, and never as an icon in lists, buttons or the tab bar. The name is
 * part of the picture (the label carries it for screen readers), so it keeps
 * its size beside the mark when the system text size grows. Callers keep
 * clear space of a quarter of `size` around it.
 */
export function Logo({ size = 28, wordmark = true, mono = false, label = 'Muhasabah', style }: LogoProps) {
  const theme = useTheme();
  const styles = useStyles();
  const reed = mono ? theme.colors.ink : theme.colors.accent;
  const ink = mono ? theme.colors.ink : theme.colors.dawn;
  const named = wordmark && size >= WORDMARK_FROM;
  return (
    <View style={[styles.logo, style]} accessible accessibilityRole="image" accessibilityLabel={label}>
      <Svg width={size} height={size} viewBox={VIEW_BOX} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <G transform="rotate(40 24 24)">
          <Path d={REED} fill={reed} fillRule="evenodd" />
        </G>
        <Path d={INK} fill={ink} />
      </Svg>
      {named ? (
        <Text variant="title2" maxFontSizeMultiplier={1} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
          {label}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  logo: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
}));
