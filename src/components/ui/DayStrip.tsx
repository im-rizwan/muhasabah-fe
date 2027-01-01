import { useMemo, useState } from 'react';
import { I18nManager, Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { slots, type GlidePlace } from '@/components/glide/glide';
import { GlideThumb } from '@/components/glide/GlideThumb';
import { useGlide } from '@/components/glide/useGlide';
import { makeStyles, space, type ColorName } from '@/theme';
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
 * chosen, sits on `accent-soft`. No day is ever marked missed or empty. A
 * finger can glide along them (components/glide).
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

  // The first places are empty where there are fewer days than places
  const empty = Math.max(0, places - days.length);
  const count = days.length;
  const [size, setSize] = useState({ width: 0, height: 0 });
  const cells = useMemo<GlidePlace[] | null>(() => (size.width && count ? slots(empty + count, size.width, size.height, 0, space[1], I18nManager.isRTL).slice(empty) : null), [empty, count, size]);
  const glide = useGlide({ places: cells, at: days.findIndex((d) => d.value === current), onLand: (i) => setCurrent(days[i]!.value), testID: 'day-strip-glide' });
  const blanks = Array.from({ length: empty }, (_, i) => <View key={`place${i}`} style={styles.place} />);

  return (
    <GestureDetector gesture={glide.gesture} touchAction="pan-y" userSelect="none">
      <View
        ref={glide.view}
        collapsable={false}
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
        style={[styles.row, style]}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          setSize((was) => (was.width === width && was.height === height ? was : { width, height }));
        }}
        {...arrowKeys('radio')}
      >
        {/* Once measured, the days' grounds lie under the chosen one's, which moves; the words are over both */}
        {cells?.[0] ? (
          <>
            <View pointerEvents="none" style={styles.grounds}>
              {blanks}
              {days.map((d) => (
                <View key={String(d.value)} style={[styles.ground, d.today && styles.today]} />
              ))}
            </View>
            <GlideThumb glide={glide} place={cells[0]} style={styles.thumb} testID="day-strip-thumb" />
          </>
        ) : null}
        {blanks}
        {days.map((d, i) => {
          const on = d.value === current;
          const fg: ColorName = i === glide.shown ? 'onAccent' : d.today ? 'accentInk' : 'ink';
          return (
            <Pressable
              key={String(d.value)}
              accessibilityRole="radio"
              accessibilityLabel={d.label ?? `${d.weekday} ${d.date}`}
              accessibilityState={{ checked: on }}
              {...ariaChecked(on)}
              onPress={() =>
                glide.press(() => {
                  if (on) return;
                  haptics.land();
                  setCurrent(d.value);
                })
              }
              style={(state) => [
                styles.day,
                fade,
                cells ? styles.clear : styles.ground,
                !cells && d.today && styles.today,
                (state.pressed || isHovered(state)) && !on && !glide.gliding && styles.pressed,
                !cells && on && styles.on,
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
    </GestureDetector>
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
    overflow: 'hidden',
  },
  grounds: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, flexDirection: 'row', gap: t.space[1] },
  ground: { flex: 1, minWidth: 0, borderRadius: t.radius.md, borderWidth: 1, borderColor: t.colors.line, backgroundColor: t.colors.surface },
  clear: { borderColor: 'transparent' },
  thumb: { borderRadius: t.radius.md, backgroundColor: t.colors.accent },
  today: { backgroundColor: t.colors.accentSoft, borderColor: t.colors.accentSoft },
  pressed: { backgroundColor: t.colors.surfaceSunken },
  on: { backgroundColor: t.colors.accent, borderColor: t.colors.accent },
  weekday: { opacity: WEEKDAY_OPACITY },
}));
