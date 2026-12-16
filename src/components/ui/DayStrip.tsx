import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { makeStyles, useTheme, type ColorName } from '@/theme';
import { RIPPLE_ON_ACCENT, RIPPLE_ON_SURFACE, withAlpha } from '@/utils/color';
import { haptics } from '@/utils/haptics';
import { Text } from './Text';
import { useControllable } from './useControllable';

export type DayValue = string | number;

export interface DayStripDay {
  value: DayValue;
  /** Short weekday shown above the date: "Tue". */
  weekday: string;
  /** Day of the month: 12. */
  date: string | number;
  /** Full name for screen readers: "Tuesday 12 December". */
  label?: string;
  today?: boolean;
}

export interface DayStripProps {
  /** The last seven days, oldest first, today last. */
  days: DayStripDay[];
  /** Controlled day. Leave out and use `defaultValue` to let the strip keep its own. */
  value?: DayValue;
  /** Defaults to the day marked `today`. */
  defaultValue?: DayValue;
  onChange?: (value: DayValue) => void;
  /** Accessible group name; "Day" by default. */
  label?: string;
  style?: StyleProp<ViewStyle>;
}

// .mh-days__day: at least 64px tall, 2px between weekday and date; the weekday at 80%.
const DAY_MIN_HEIGHT = 64;
const DAY_LINE_GAP = 2;
const WEEKDAY_OPACITY = 0.8;

/**
 * Picks which day a log belongs to from the last seven days: equal cells,
 * weekday over date. The chosen day fills with `accent`; today, when not
 * chosen, sits on `accent-soft`. No day is ever marked missed or empty.
 */
export function DayStrip({ days, value, defaultValue, onChange, label = 'Day', style }: DayStripProps) {
  const theme = useTheme();
  const styles = useStyles();
  const fallback = defaultValue ?? days.find((d) => d.today)?.value;
  const [current, setCurrent] = useControllable<DayValue | undefined>(value, fallback, (v) => {
    if (v !== undefined) onChange?.(v);
  });

  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[styles.row, style]}>
      {days.map((d) => {
        const on = d.value === current;
        const fg: ColorName = on ? 'onAccent' : d.today ? 'accentInk' : 'ink';
        return (
          <Pressable
            key={String(d.value)}
            accessibilityRole="radio"
            accessibilityLabel={d.label ?? `${d.weekday} ${d.date}`}
            accessibilityState={{ checked: on }}
            onPress={() => {
              if (on) return;
              haptics.selection();
              setCurrent(d.value);
            }}
            android_ripple={{
              color: on ? withAlpha(theme.colors.onAccent, RIPPLE_ON_ACCENT) : withAlpha(theme.colors.accent, RIPPLE_ON_SURFACE),
            }}
            style={({ pressed }) => [
              styles.day,
              d.today && styles.today,
              pressed && !on && styles.pressed,
              on && styles.on,
            ]}
          >
            <Text variant="caption" color={fg} align="center" style={styles.weekday} numberOfLines={1}>
              {d.weekday}
            </Text>
            <Text variant="label" color={fg} align="center" tabular>
              {String(d.date)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignSelf: 'stretch', gap: t.space[1] },
  day: {
    flex: 1,
    minWidth: 0,
    minHeight: DAY_MIN_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    gap: DAY_LINE_GAP,
    borderRadius: t.radius.md,
    backgroundColor: t.colors.surface,
    overflow: 'hidden',
  },
  today: { backgroundColor: t.colors.accentSoft },
  pressed: { backgroundColor: t.colors.surfaceSunken },
  on: { backgroundColor: t.colors.accent },
  weekday: { opacity: WEEKDAY_OPACITY },
}));
