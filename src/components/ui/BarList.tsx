import { View, type StyleProp, type ViewStyle } from 'react-native';
import { makeStyles } from '@/theme';
import { Text } from './Text';
import { LIST_ITEM } from '@/components/web/aria';

export interface BarListItem {
  label: string;
  value: number;
  /** A readable value to show and speak: "2 h 30 min". Defaults to the number. */
  display?: string;
}

export interface BarListProps {
  /** Three to seven rows, largest first; "Other" last if you group the rest. */
  items: BarListItem[];
  /** The value of a full bar; the largest value by default. */
  max?: number;
  /** Accessible name of the list. */
  label?: string;
  style?: StyleProp<ViewStyle>;
}

// .mh-bars__track: 8px, presence-3 on presence-0. A bar never draws under 2%.
const BAR_HEIGHT = 8;
const MIN_PERCENT = 2;

/** The share of a full bar, as a whole percentage (2 to 100). */
export function barPercent(value: number, top: number): number {
  const pct = Math.round(((Number(value) || 0) / top) * 100);
  return Math.min(100, Math.max(MIN_PERCENT, pct));
}

/**
 * Compares a few amounts as horizontal bars: label and value on one line, a
 * bar beneath. Bars only show where time went: no targets, red bars or
 * comparisons with other people. Each row is read as "label, value".
 */
export function BarList({ items, max, label, style }: BarListProps) {
  const styles = useStyles();
  const top = Number(max) || items.reduce((m, it) => Math.max(m, Number(it.value) || 0), 0) || 1;

  return (
    <View accessibilityRole="list" accessibilityLabel={label} style={[styles.list, style]}>
      {items.map((it) => {
        const shown = it.display ?? String(it.value);
        return (
          <View key={it.label} accessible accessibilityLabel={`${it.label}, ${shown}`} style={styles.item} {...LIST_ITEM}>
            <View style={styles.head}>
              <Text variant="label" style={styles.label}>
                {it.label}
              </Text>
              <Text variant="label" weight={400} color="inkMuted" tabular numberOfLines={1} style={styles.value}>
                {shown}
              </Text>
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${barPercent(it.value, top)}%` }]} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  list: { alignSelf: 'stretch', gap: t.space[3] },
  item: { gap: t.space[1] },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: t.space[3] },
  label: { flexShrink: 1 },
  value: { flexShrink: 0 },
  track: { height: BAR_HEIGHT, borderRadius: t.radius.full, backgroundColor: t.colors.presence0, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: t.radius.full, backgroundColor: t.colors.presence3 },
}));
