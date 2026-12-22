import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { makeStyles, useTheme } from '@/theme';
import { RIPPLE_ON_SURFACE, withAlpha } from '@/utils/color';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { isHovered, usePressFade } from '@/components/web/hover';

export interface QuickLogItem {
  /** Passed to `onSelect`; defaults to the label. */
  id?: string;
  icon: IconName;
  /** One or two words: "Quran", "Sleep", "Move". */
  label: string;
}

export interface QuickLogProps {
  /** Four to eight tiles, in the order the person uses them. */
  items: QuickLogItem[];
  /** Tiles per row; 4 by default. */
  columns?: number;
  /** Accessible name for the group: "Log something". */
  label?: string;
  /** Called with the tile's id (or label) to open that kind of log. */
  onSelect?: (id: string) => void;
  style?: StyleProp<ViewStyle>;
}

// .mh-quick__tile: at least 72px tall with a 22px icon.
const TILE_MIN_HEIGHT = 72;
const TILE_ICON = 22;

/**
 * A grid of tiles that each open one kind of log, for the top of Today and
 * Health. A tile is a way in, not a checklist: no counts, ticks or done states.
 */
export function QuickLog({ items, columns = 4, label, onSelect, style }: QuickLogProps) {
  const theme = useTheme();
  const styles = useStyles();
  const fade = usePressFade();
  const cols = Math.max(1, Math.floor(columns) || 4);
  const rows: QuickLogItem[][] = [];
  for (let i = 0; i < items.length; i += cols) rows.push(items.slice(i, i + cols));

  return (
    <View role="group" accessibilityLabel={label} style={[styles.grid, style]}>
      {rows.map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map((it) => {
            const id = it.id ?? it.label;
            return (
              <Pressable
                key={id}
                accessibilityRole="button"
                accessibilityLabel={it.label}
                onPress={() => onSelect?.(id)}
                android_ripple={{ color: withAlpha(theme.colors.accent, RIPPLE_ON_SURFACE) }}
                style={(state) => [styles.tile, fade, (state.pressed || isHovered(state)) && styles.pressed]}
              >
                <Icon name={it.icon} size={TILE_ICON} color="accent" />
                <Text variant="caption" align="center">
                  {it.label}
                </Text>
              </Pressable>
            );
          })}
          {/* Empty cells keep the last row's tiles the same width as the rest. */}
          {Array.from({ length: cols - row.length }, (_, k) => (
            <View key={`gap-${k}`} style={styles.spacer} />
          ))}
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  grid: { alignSelf: 'stretch', gap: t.space[2] },
  row: { flexDirection: 'row', gap: t.space[2] },
  tile: {
    flex: 1,
    minWidth: 0,
    minHeight: TILE_MIN_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space[1],
    paddingVertical: t.space[2],
    paddingHorizontal: t.space[1],
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.line,
    backgroundColor: t.colors.surface,
    overflow: 'hidden',
  },
  pressed: { backgroundColor: t.colors.surfaceSunken },
  spacer: { flex: 1 },
}));
