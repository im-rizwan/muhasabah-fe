import { useMemo, useState } from 'react';
import { I18nManager, Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { slots, type GlidePlace } from '@/components/glide/glide';
import { GlideThumb } from '@/components/glide/GlideThumb';
import { useGlide } from '@/components/glide/useGlide';
import { makeStyles, space } from '@/theme';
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
 * or red-to-green; a low score is information, not a failure. A finger can glide
 * along them (components/glide).
 */
export function Rating(props: RatingProps) {
  const { label, value, defaultValue, onChange, max = 5, lowLabel, highLabel, style } = props;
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

  const count = choices.length;
  const [size, setSize] = useState({ width: 0, height: 0 });
  const places = useMemo<GlidePlace[] | null>(() => (size.width ? slots(count, size.width, size.height, 0, space[2], I18nManager.isRTL) : null), [count, size]);
  const glide = useGlide({ places, at: current === undefined ? -1 : choices.indexOf(current), onLand: (i) => setCurrent(choices[i]!), testID: 'rating-glide' });

  return (
    <View style={[styles.wrap, style]}>
      <GestureDetector gesture={glide.gesture} touchAction="pan-y" userSelect="none">
        <View
          ref={glide.view}
          collapsable={false}
          accessibilityRole="radiogroup"
          accessibilityLabel={label}
          style={styles.row}
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            setSize((was) => (was.width === width && was.height === height ? was : { width, height }));
          }}
          {...arrowKeys('radio')}
        >
          {/* Once measured, the rings lie under the chosen one's, which moves; the numbers are over both */}
          {places?.[0] ? (
            <>
              <View pointerEvents="none" style={styles.grounds}>
                {choices.map((n) => (
                  <View key={n} style={[styles.ground, styles.ring]} />
                ))}
              </View>
              <GlideThumb glide={glide} place={places[0]} style={[styles.thumb, styles.optionOn]} testID="rating-thumb" />
            </>
          ) : null}
          {choices.map((n, i) => {
            const on = n === current;
            const lit = i === glide.shown;
            const end = n === 1 && lowLabel ? `, ${lowLabel}` : n === choices.length && highLabel ? `, ${highLabel}` : '';
            return (
              <Pressable
                key={n}
                accessibilityRole="radio"
                accessibilityLabel={`${n}${end}`}
                accessibilityState={{ checked: on }}
                {...ariaChecked(on)}
                onPress={() =>
                  glide.press(() => {
                    if (on) return;
                    haptics.land();
                    setCurrent(n);
                  })
                }
                style={({ pressed }) => [styles.option, places ? styles.clear : styles.ring, pressed && !on && !glide.gliding && styles.pressed, on && !places && styles.optionOn]}
              >
                <Text weight={lit ? 600 : 500} color={lit ? 'accentInk' : 'ink'} tabular align="center">
                  {n}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </GestureDetector>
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
    overflow: 'hidden',
  },
  // Its border stays and only goes out of sight: on Android a view that cuts off what is outside it shows nothing at all once it loses its border
  clear: { borderColor: 'transparent' },
  ring: { borderWidth: RING, borderColor: t.colors.lineStrong, backgroundColor: t.colors.surfaceRaised },
  grounds: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, flexDirection: 'row', gap: t.space[2] },
  ground: { flex: 1, borderRadius: t.radius.full },
  thumb: { borderRadius: t.radius.full },
  pressed: { backgroundColor: t.colors.surfaceSunken },
  optionOn: { borderWidth: RING_ON, borderColor: t.colors.accent, backgroundColor: t.colors.accentSoft },
  ends: { flexDirection: 'row', justifyContent: 'space-between', gap: t.space[3] },
  end: { flexShrink: 1 },
}));
