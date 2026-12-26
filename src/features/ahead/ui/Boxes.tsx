import { memo, useMemo, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Svg, { G, Path, Rect } from 'react-native-svg';
import { Text } from '@/components/ui/Text';
import { makeStyles, useTheme } from '@/theme';
import { boxes, boxSide, gridHeight, gridWidth, rowOf, type GridSize } from '../grid';

/** The line round a box still ahead. */
const LINE = 1;
/** Days given beyond sixty-three are gold, a little softer than today. */
export const BEYOND_OPACITY = 0.7;
/** The ring round today, and the room it needs past the edge of the boxes. */
const RING = 2;
const ringGap = ({ gap }: GridSize) => Math.max(RING, Math.min(gap, 3));
const ROOM = 6;

export interface BoxesProps {
  size: GridSize;
  /** The boxes drawn here, `to` not included; `from` begins a row. */
  from: number;
  to: number;
  /** Today's box: those before it are filled, those after it open. */
  now: number;
  /** The first box beyond sixty-three. */
  beyond: number;
  /** How round the corners are. */
  round: number;
}

/** Rows of boxes: filled for what has been lived, today ringed, open for what is ahead, gold beyond sixty-three. */
export const Boxes = memo(function Boxes({ size, from, to, now, beyond, round }: BoxesProps) {
  const { colors } = useTheme();
  const top = rowOf(size, from);
  const d = useMemo(() => {
    const lived = Math.min(to, Math.max(from, now));
    const gold = Math.min(lived, Math.max(from, beyond));
    return {
      lived: boxes(size, from, gold, top, round),
      beyond: boxes(size, gold, lived, top, round),
      ahead: boxes(size, Math.max(from, now + 1), to, top, round, LINE / 2),
    };
  }, [size, from, to, now, beyond, round, top]);
  const side = boxSide(size);
  const ring = ringGap(size);
  const [x, y] = [(now % size.across) * size.pitch, (rowOf(size, now) - top) * size.pitch];
  return (
    // Moved with a group, not a viewBox: that would shrink the boxes to fit a height rounded to whole pixels
    <Svg width={gridWidth(size) + ROOM * 2} height={gridHeight(size, to - from) + ROOM * 2} style={{ margin: -ROOM }}>
      <G transform={`translate(${ROOM} ${ROOM})`}>
        {d.lived ? <Path d={d.lived} fill={colors.presence3} /> : null}
        {d.beyond ? <Path d={d.beyond} fill={colors.dawn} fillOpacity={BEYOND_OPACITY} /> : null}
        {d.ahead ? <Path d={d.ahead} fill="none" stroke={colors.lineStrong} strokeWidth={LINE} /> : null}
        {now >= from && now < to ? (
          <>
            <Rect x={x - ring} y={y - ring} width={side + ring * 2} height={side + ring * 2} rx={round + ring} fill={colors.surface} stroke={colors.dawn} strokeWidth={RING} />
            <Rect x={x} y={y} width={side} height={side} rx={round} fill={colors.dawn} />
          </>
        ) : null}
      </G>
    </Svg>
  );
});

/** The tag grows with the text size this far, so a year of days keeps a height known before it is drawn. */
const TAG_SCALE_MAX = 1.4;
const TAG_LINE = 18;
const TAG_PADDING = 2;
const ARROW = 6;
const TAG_TOP = 5;
export const tagHeight = (fontScale: number) => TAG_TOP + ARROW + Math.ceil(TAG_LINE * Math.min(fontScale, TAG_SCALE_MAX)) + TAG_PADDING * 2;

/** "Today", under today's box and pointing at it. */
export function TodayTag({ size, now }: { size: GridSize; now: number }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [width, setWidth] = useState(56);
  const middle = (now % size.across) * size.pitch + boxSide(size) / 2;
  const left = Math.max(0, Math.min(gridWidth(size) - width, middle - width / 2));
  return (
    <View style={styles.tag}>
      <Svg width={ARROW * 2} height={ARROW} style={{ marginLeft: middle - ARROW }}>
        <Path d={`M0 ${ARROW}L${ARROW} 0L${ARROW * 2} ${ARROW}z`} fill={colors.dawn} />
      </Svg>
      <View style={[styles.pill, { left }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <Text variant="caption" weight={600} color="canvas" numberOfLines={1} maxFontSizeMultiplier={TAG_SCALE_MAX}>
          Today
        </Text>
      </View>
    </View>
  );
}

/** The line height of a key's words. */
const KEY_LINE = 20;

export type KeyKind = 'lived' | 'ahead' | 'beyond';

/** "■ Lived  11,242 days": the name of the boxes it stands over, drawn as they are. */
export function BoxKey({ kind, name, words }: { kind: KeyKind; name: string; words?: string }) {
  const styles = useStyles();
  const { fontScale } = useWindowDimensions();
  return (
    <View style={styles.key}>
      {/* On the first line, however many the words take */}
      <View style={[styles.first, { height: KEY_LINE * fontScale }]}>
        <View style={[styles.swatch, styles[kind]]} />
      </View>
      <Text style={styles.name} color="inkMuted" variant="label" weight={400} tabular>
        <Text variant="label" weight={600} color="ink">
          {name}
        </Text>
        {words ? `  ${words}` : ''}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  tag: { paddingTop: TAG_TOP },
  pill: { alignSelf: 'flex-start', paddingHorizontal: t.space[2], paddingVertical: TAG_PADDING, borderRadius: t.radius.full, backgroundColor: t.colors.dawn },
  key: { flexDirection: 'row', gap: t.space[2], flexShrink: 1 },
  name: { flexShrink: 1 },
  first: { justifyContent: 'center' },
  swatch: { width: 12, height: 12, borderRadius: 3 },
  lived: { backgroundColor: t.colors.presence3 },
  ahead: { borderWidth: 1.5, borderColor: t.colors.lineStrong },
  beyond: { backgroundColor: t.colors.dawn, opacity: BEYOND_OPACITY },
}));
