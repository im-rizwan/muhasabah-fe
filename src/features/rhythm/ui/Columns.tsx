import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/Text';
import { makeStyles } from '@/theme';

export interface ColumnItem {
  key: string;
  label: string;
  /** Spoken, and shown over the chart when the column is chosen. */
  title: string;
  words: string;
  /** 0 to 1; null when there is nothing to say yet. */
  height: number | null;
}

export interface ColumnsProps {
  items: readonly ColumnItem[];
  /** The column chosen at first. */
  start: number;
  /** Beside the chosen column's words: a way to open it. */
  action?: (item: ColumnItem) => ReactNode;
}

const HEIGHT = 96;
/** An empty column is still a day or a week that was lived: a line, not a gap. */
const FLOOR = 3;

/**
 * Upright bars, one of them chosen, with its dates and number written above.
 * Press any other to read it. One hue: what matters is the shape.
 */
export function Columns({ items, start, action }: ColumnsProps) {
  const styles = useStyles();
  const [picked, setPicked] = useState<string | null>(null);
  const at = items.findIndex((i) => i.key === picked);
  const chosen = items[at >= 0 ? at : start] ?? items[0];
  if (!chosen) return null;
  return (
    <View style={styles.chart}>
      <View style={styles.readout}>
        <View style={styles.words} accessibilityLiveRegion="polite">
          <Text variant="label" weight={600} tabular>
            {chosen.words}
          </Text>
          <Text variant="caption" color="inkMuted">
            {chosen.title}
          </Text>
        </View>
        {action?.(chosen)}
      </View>
      <View style={styles.columns} role="group">
        {items.map((c) => {
          const on = c.key === chosen.key;
          return (
            <Pressable
              key={c.key}
              accessibilityRole="button"
              accessibilityLabel={`${c.title}: ${c.words}`}
              accessibilityState={{ selected: on, disabled: c.height === null }}
              disabled={c.height === null}
              onPress={() => setPicked(c.key)}
              style={styles.column}
            >
              <View style={styles.space}>
                {c.height === null ? null : <View style={[styles.bar, { height: Math.max(FLOOR, Math.round(Math.min(1, c.height) * HEIGHT)) }, c.height === 0 && styles.none, on && styles.on]} />}
              </View>
              <Text variant="caption" color={on ? 'accentInk' : 'inkMuted'} weight={on ? 600 : 400} align="center" numberOfLines={1} maxFontSizeMultiplier={1.2} tabular>
                {c.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const BAR_MAX = 36;

const useStyles = makeStyles((t) => ({
  chart: { gap: t.space[4] },
  readout: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[3], minHeight: t.size.controlSm },
  words: { flex: 1, minWidth: 0 },
  columns: { flexDirection: 'row', gap: 4 },
  column: { flex: 1, minWidth: 0, gap: t.space[1], alignItems: 'stretch' },
  space: { height: HEIGHT, justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: '100%', maxWidth: BAR_MAX, backgroundColor: t.colors.presence2, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  none: { backgroundColor: t.colors.lineStrong, borderRadius: 1 },
  on: { backgroundColor: t.colors.accent },
}));
