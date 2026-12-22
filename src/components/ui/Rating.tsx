import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { makeStyles, useTheme } from '@/theme';
import { RIPPLE_ON_SURFACE, withAlpha } from '@/utils/color';
import { haptics } from '@/utils/haptics';
import { Text } from './Text';
import { useControllable } from './useControllable';
import { ariaChecked, arrowKeys } from '@/components/web/aria';

export interface RatingProps {
  /** The question; also the accessible name of the group. */
  label: string;
  /**
   * Controlled score; `undefined` means nothing chosen (a cleared or new log).
   * Leave the prop out entirely and use `defaultValue` to let the rating keep its own.
   */
  value?: number;
  defaultValue?: number;
  onChange?: (value: number) => void;
  /** 5 by default. */
  max?: number;
  /** Words under each end: "Distracted", "Fully present". Always give them. */
  lowLabel?: string;
  highLabel?: string;
  style?: StyleProp<ViewStyle>;
}

// .mh-rating__opt.is-on draws a 2px accent ring (1px border plus a 1px inset).
const RING = 1;
const RING_ON = 2;

/**
 * A 1 to 5 score for something felt rather than counted: a row of round
 * numbered choices (a radio group) with the end words beneath. No stars, faces
 * or red-to-green; a low score is information, not a failure.
 */
export function Rating(props: RatingProps) {
  const { label, value, defaultValue, onChange, max = 5, lowLabel, highLabel, style } = props;
  const theme = useTheme();
  const styles = useStyles();
  // Passing `value` at all makes the score controlled, so `value={undefined}` shows nothing chosen.
  const [current, setCurrent] = useControllable<number | undefined>(
    value,
    defaultValue,
    (v) => {
      if (v !== undefined) onChange?.(v);
    },
    'value' in props
  );
  const choices = Array.from({ length: Math.max(1, Math.floor(max)) }, (_, i) => i + 1);

  return (
    <View style={[styles.wrap, style]}>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.row} {...arrowKeys('radio')}>
        {choices.map((n) => {
          const on = n === current;
          const end = n === 1 && lowLabel ? `, ${lowLabel}` : n === choices.length && highLabel ? `, ${highLabel}` : '';
          return (
            <Pressable
              key={n}
              accessibilityRole="radio"
              accessibilityLabel={`${n}${end}`}
              accessibilityState={{ checked: on }}
              {...ariaChecked(on)}
              onPress={() => {
                if (on) return;
                haptics.selection();
                setCurrent(n);
              }}
              android_ripple={{ color: withAlpha(theme.colors.accent, RIPPLE_ON_SURFACE) }}
              style={({ pressed }) => [styles.option, pressed && !on && styles.pressed, on && styles.optionOn]}
            >
              <Text weight={on ? 600 : 500} color={on ? 'accentInk' : 'ink'} tabular align="center">
                {n}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {lowLabel || highLabel ? (
        <View style={styles.ends} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
          <Text variant="caption" color="inkMuted" style={styles.end}>
            {lowLabel ?? ''}
          </Text>
          <Text variant="caption" color="inkMuted" style={styles.end}>
            {highLabel ?? ''}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { alignSelf: 'stretch', gap: t.space[2] },
  row: { flexDirection: 'row', gap: t.space[2] },
  option: {
    flex: 1,
    minWidth: 0,
    minHeight: t.size.targetMin,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: t.radius.full,
    borderWidth: RING,
    borderColor: t.colors.lineStrong,
    backgroundColor: t.colors.surfaceRaised,
    overflow: 'hidden',
  },
  pressed: { backgroundColor: t.colors.surfaceSunken },
  optionOn: { borderWidth: RING_ON, borderColor: t.colors.accent, backgroundColor: t.colors.accentSoft },
  ends: { flexDirection: 'row', justifyContent: 'space-between', gap: t.space[3] },
  end: { flexShrink: 1 },
}));
