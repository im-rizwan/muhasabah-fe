import { memo, useMemo, useState } from 'react';
import { PixelRatio, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTheme } from '@/theme';
import { centreOf, gaps, gridHeight, gridSize, gridWidth, stretch } from '../grid';
import { boxesOf, LIFE_DAYS } from '../logic';

/** Twelve weeks to a row: a whole life on about one screen, each day still a box of its own. */
export const ACROSS = 84;
const BOX_MAX = 6;
/** Days ahead are lighter than days lived, but dark enough to see one by one at this size. */
export const AHEAD_OPACITY = 0.45;
/** The ring that finds today among thousands. */
const RING = 7;

export interface LifeGridProps {
  /** Days gone by; the next box is today's. */
  lived: number;
  /** What the picture says, in words. */
  label: string;
}

/** A life, one box for each day: filled for those gone by, today ringed, open for those ahead. Days beyond sixty-three follow in gold. */
export const LifeGrid = memo(function LifeGrid({ lived, label }: LifeGridProps) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const boxes = boxesOf({ lived });
  const size = useMemo(() => gridSize(width, ACROSS, PixelRatio.get(), BOX_MAX), [width]);
  const lines = useMemo(() => (width > 0 ? gaps(size, boxes) : ''), [width, size, boxes]);
  const today = centreOf(size, lived);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))} style={{ alignItems: 'center' }}>
      {width > 0 ? (
        // Room for the ring at the edges
        <Svg width={gridWidth(size)} height={gridHeight(size, boxes)} style={{ overflow: 'visible' }}>
          <Path d={stretch(size, 0, Math.min(lived, LIFE_DAYS))} fill={theme.colors.presence3} />
          <Path d={stretch(size, LIFE_DAYS, lived)} fill={theme.colors.dawn} />
          <Path d={stretch(size, lived + 1, boxes)} fill={theme.colors.inkDisabled} fillOpacity={AHEAD_OPACITY} />
          <Path d={stretch(size, lived, lived + 1)} fill={theme.colors.accent} />
          <Path d={lines} fill={theme.colors.surface} />
          <Circle cx={today.x} cy={today.y} r={RING} fill="none" stroke={theme.colors.accent} strokeWidth={2} />
        </Svg>
      ) : null}
    </View>
  );
});
