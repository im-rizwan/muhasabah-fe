import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { makeStyles, useTheme } from '@/theme';
import { Text } from './Text';

export interface LogoProps {
  /** The mark's height in px. Default 28; the name shows with it from 24 (design-system Logo). */
  size?: number;
  /** Show the name beside the mark. Default true; left out below 24px. */
  wordmark?: boolean;
  /** The whole mark in one colour (the ink colour). */
  mono?: boolean;
  /** For screen readers. Default "Muhasabah". */
  label?: string;
  style?: StyleProp<ViewStyle>;
}

// design-system/logo/mark.svg: the closed journal, in this view box
const VIEW_BOX = '20 12.4 60 76';
const RATIO = 60 / 76;
const BACK = 'M23 80.2A4 4 0 0 0 27 84.2H73A4 4 0 0 0 77 80.2V82.8A4 4 0 0 1 73 86.8H27A4 4 0 0 1 23 82.8Z';
const PAGES = 'M23 76.8A4 4 0 0 0 27 80.8H73A4 4 0 0 0 77 76.8V80.4A4 4 0 0 1 73 84.4H27A4 4 0 0 1 23 80.4Z';
const COVER = 'M27 14H73A4 4 0 0 1 77 18V77A4 4 0 0 1 73 81H27A4 4 0 0 1 23 77V18A4 4 0 0 1 27 14Z';
const SHADE = 'M37 14L38.99 14L59.41 41.82A9.6 9.6 0 0 1 59.41 53.18L38.99 81L37 81L58.12 52.24A8 8 0 0 0 58.12 42.76Z';
const FLAP = 'M37 14L58.12 42.76A8 8 0 0 1 58.12 52.24L37 81H27A4 4 0 0 1 23 77V18A4 4 0 0 1 27 14Z';
const LINE = 'M33.15 14L55.62 44.6A4.9 4.9 0 0 1 55.62 50.4L33.15 81';
// design-system/logo/mark-one-colour.svg
const ONE_COLOUR =
  'M37 14L58.12 42.76A8 8 0 0 1 58.12 52.24L37 81H27A4 4 0 0 1 23 77V18A4 4 0 0 1 27 14ZM40.47 14H73A4 4 0 0 1 77 18V77A4 4 0 0 1 73 81H40.47L60.38 53.89A10.8 10.8 0 0 0 60.38 41.11ZM23 83.6H77A4 4 0 0 1 73 87.6H27A4 4 0 0 1 23 83.6Z';
// The logo's own colours, the same in every theme
const TEAL = { back: '#2c5d5b', pages: '#fff6e4', cover: '#6fb0a5', shade: '#4a8a80', flap: '#9accc2', line: '#fbe6b8' };
// The gold line is drawn wider below this height, or it would vanish
const FINE_LINE_FROM = 40;
const WORDMARK_FROM = 24;

/**
 * The Muhasabah logo (design-system README, Logo): a closed journal in soft
 * teal, with a folded flap and one gold line, and the name in Newsreader 500.
 * The journal keeps its own colours in every theme; `mono` draws it in the ink
 * colour. Never near sacred text, never inside a Motif, and never as an icon
 * in lists, buttons or the tab bar. The name is part of the picture (the label
 * carries it for screen readers), so it keeps its size beside the mark when
 * the system text size grows. Callers keep clear space of a quarter of `size`
 * around it.
 */
export function Logo({ size = 28, wordmark = true, mono = false, label = 'Muhasabah', style }: LogoProps) {
  const theme = useTheme();
  const styles = useStyles();
  const named = wordmark && size >= WORDMARK_FROM;
  return (
    <View style={[styles.logo, style]} accessible accessibilityRole="image" accessibilityLabel={label}>
      <Svg width={size * RATIO} height={size} viewBox={VIEW_BOX} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {mono ? (
          <Path d={ONE_COLOUR} fill={theme.colors.ink} />
        ) : (
          <>
            <Path testID="logo-back" d={BACK} fill={TEAL.back} />
            <Path d={PAGES} fill={TEAL.pages} />
            <Path d={COVER} fill={TEAL.cover} />
            <Path d={SHADE} fill={TEAL.shade} fillOpacity={0.6} />
            <Path d={FLAP} fill={TEAL.flap} />
            <Path d={LINE} fill="none" stroke={TEAL.line} strokeWidth={size < FINE_LINE_FROM ? 2.2 : 1.3} />
          </>
        )}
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
