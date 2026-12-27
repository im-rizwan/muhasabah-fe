import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { makeStyles, type ColorName } from '@/theme';
import { haptics } from '@/utils/haptics';
import { Text } from './Text';
import { useControllable } from './useControllable';
import { isHovered, usePressFade } from '@/components/web/hover';
import { ariaChecked, arrowKeys } from '@/components/web/aria';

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
  /** A run of days, oldest first: at most seven. */
  days: DayStripDay[];
  /** How many places the row has when there are fewer days than that: the days keep to the right, each as wide as in a full row. */
  places?: number;
  /**
   * Controlled day; `undefined` means no day chosen. Leave the prop out entirely
   * and use `defaultValue` to let the strip keep its own.
   */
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
// Seven cells share the width, so large text grows only as far as "Wed" and "28" still fit on a small phone
const WEEKDAY_MAX_SCALE = 1.2;
const DATE_MAX_SCALE = 1.5;

/**
 * Picks which day a log belongs to from a run of days: equal cells,
 * weekday over date. The chosen day fills with `accent`; today, when not
 * chosen, sits on `accent-soft`. No day is ever marked missed or empty.
 */
export function DayStrip(props: DayStripProps) {
  const { days, places = days.length, value, defaultValue, onChange, label = 'Day', style } = props;
  const styles = useStyles();
  const fade = usePressFade();
  const controlled = 'value' in props;
  const has = (v: DayValue | undefined) => v !== undefined && days.some((d) => d.value === v);
  const today = days.find((d) => d.today)?.value;
  const fallback = has(defaultValue) ? defaultValue : today;
  const [chosen, setCurrent] = useControllable<DayValue | undefined>(
    value,
    defaultValue ?? today,
    (v) => {
      if (v !== undefined) onChange?.(v);
    },
    controlled
  );
  // Uncontrolled, the days may arrive after the first render (still loading), or
  // the kept day may drop out of the list: fall back to the default, then today.
  const current = controlled || has(chosen) ? chosen : fallback;

  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[styles.row, style]} {...arrowKeys('radio')}>
      {Array.from({ length: Math.max(0, places - days.length) }, (_, i) => (
        <View key={`place${i}`} style={styles.place} />
      ))}
      {days.map((d) => {
        const on = d.value === current;
        const fg: ColorName = on ? 'onAccent' : d.today ? 'accentInk' : 'ink';
        return (
          <Pressable
            key={String(d.value)}
            accessibilityRole="radio"
            accessibilityLabel={d.label ?? `${d.weekday} ${d.date}`}
            accessibilityState={{ checked: on }}
            {...ariaChecked(on)}
            onPress={() => {
              if (on) return;
              haptics.selection();
              setCurrent(d.value);
            }}
            style={(state) => [
              styles.day,
              fade,
              d.today && styles.today,
              (state.pressed || isHovered(state)) && !on && styles.pressed,
              on && styles.on,
            ]}
          >
            <Text variant="caption" color={fg} align="center" style={styles.weekday} numberOfLines={1} maxFontSizeMultiplier={WEEKDAY_MAX_SCALE}>
              {d.weekday}
            </Text>
            <Text variant="label" color={fg} align="center" tabular numberOfLines={1} maxFontSizeMultiplier={DATE_MAX_SCALE}>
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
  place: { flex: 1, minWidth: 0 },
  day: {
    flex: 1,
    minWidth: 0,
    minHeight: DAY_MIN_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    gap: DAY_LINE_GAP,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.line,
    backgroundColor: t.colors.surface,
    overflow: 'hidden',
  },
  today: { backgroundColor: t.colors.accentSoft, borderColor: t.colors.accentSoft },
  pressed: { backgroundColor: t.colors.surfaceSunken },
  on: { backgroundColor: t.colors.accent, borderColor: t.colors.accent },
  weekday: { opacity: WEEKDAY_OPACITY },
}));
