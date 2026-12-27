import { useMemo, type ReactNode } from 'react';
import { PixelRatio, View } from 'react-native';
import { makeStyles } from '@/theme';
import { gridSize, gridWidth, rowOf } from '../grid';
import type { Ahead } from '../logic';
import { boxesFor, boxesTo63, boxOf, type WholeZoom } from '../zoom';
import { Boxes, TodayTag } from './Boxes';

/**
 * How each zoom is laid out, so that a whole life stands on one screen: boxes
 * to a row on a phone and on a wide page (63 years are 7 rows of 9, or 3 of
 * 21; a row of months is then 3 years), the most a box may take, how much of
 * that is the gap, and the corners.
 */
const LAYOUT: Record<WholeZoom, { across: number; wide: number; max: number; share: number; round: number }> = {
  years: { across: 9, wide: 21, max: 48, share: 0.14, round: 6 },
  months: { across: 27, wide: 36, max: 18, share: 0.25, round: 2 },
  weeks: { across: 52, wide: 78, max: 10, share: 0.22, round: 0.5 },
};
/** The room from which the wide layout is used. */
const WIDE = 520;

export interface LifeWholeProps {
  zoom: WholeZoom;
  ahead: Ahead;
  /** The room there is, already measured. */
  width: number;
  /** The name of what comes after today, between today's row and the rest. */
  after: ReactNode;
}

/** A whole life at once. It opens under today's row, so today and what is ahead are named right at their boxes. */
export function LifeWhole({ zoom, ahead, width, after }: LifeWholeProps) {
  const styles = useStyles();
  const { max, share, round, ...rows } = LAYOUT[zoom];
  const across = width >= WIDE ? rows.wide : rows.across;
  const size = useMemo(() => gridSize(width, across, PixelRatio.get(), max, share), [width, across, max, share]);
  const now = boxOf(zoom, ahead.lived);
  const total = boxesFor(zoom, ahead);
  const split = Math.min(total, (rowOf(size, now) + 1) * across);
  const drawing = { size, now, beyond: boxesTo63(zoom), round };
  const middle = [styles.middle, { width: gridWidth(size) }];
  return (
    <View style={styles.life}>
      <View style={middle}>
        <Boxes {...drawing} from={0} to={split} />
        <TodayTag size={size} now={now} />
      </View>
      {after}
      {split < total ? (
        <View style={middle}>
          <Boxes {...drawing} from={split} to={total} />
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  life: { gap: t.space[3] },
  middle: { alignSelf: 'center' },
}));
