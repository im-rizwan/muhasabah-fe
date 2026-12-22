import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '@/theme';
import { LIFE_MONTHS } from '../logic';

// Three years to a row, so the whole of it is seen at once on any phone
const ACROSS = 36;
const DOWN = LIFE_MONTHS / ACROSS;
const GAP = 2;
const CELL_MAX = 14;

/** `count` boxes from box `from` on, as one path: hundreds of views would be slow to draw. */
function boxes(from: number, count: number, cell: number): string {
  let d = '';
  for (let i = from; i < from + count; i += 1) {
    const x = (i % ACROSS) * (cell + GAP);
    const y = Math.floor(i / ACROSS) * (cell + GAP);
    d += `M${x} ${y}h${cell}v${cell}h${-cell}z`;
  }
  return d;
}

export interface LifeGridProps {
  /** Months gone by. */
  lived: number;
  /** What the picture says, in words. */
  label: string;
}

/** One box for each month: filled for those gone by, the present one in full colour, open for those ahead. */
export function LifeGrid({ lived, label }: LifeGridProps) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const cell = Math.min(CELL_MAX, (width - GAP * (ACROSS - 1)) / ACROSS);
  const height = DOWN * (cell + GAP) - GAP;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))}>
      {width > 0 ? (
        <Svg width={ACROSS * (cell + GAP) - GAP} height={height}>
          <Path d={boxes(0, lived, cell)} fill={theme.colors.presence2} />
          <Path d={boxes(lived, 1, cell)} fill={theme.colors.accent} />
          <Path d={boxes(lived + 1, LIFE_MONTHS - lived - 1, cell)} fill={theme.colors.surfaceSunken} />
        </Svg>
      ) : null}
    </View>
  );
}
