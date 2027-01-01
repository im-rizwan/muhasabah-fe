import { useMemo, useState } from 'react';
import { I18nManager, Platform, Pressable, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { slots, type GlidePlace } from '@/components/glide/glide';
import { GlideThumb } from '@/components/glide/GlideThumb';
import { useGlide } from '@/components/glide/useGlide';
import { makeStyles, size as sizes } from '@/theme';
import { haptics } from '@/utils/haptics';
import { Text } from './Text';
import { ariaChecked, arrowKeys } from '@/components/web/aria';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

export interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Accessible group name. */
  label: string;
  /** Stretch to the container with equal segments (use on phones). */
  block?: boolean;
}

// .mh-seg: 3px inset track, 2px between options, 38px options with 8px corners.
const TRACK_PADDING = 3;
const OPTION_GAP = 2;
const OPTION_HEIGHT = 38;
const OPTION_RADIUS = 8;
// Large text: the words grow this far, then shrink to stay on one line, so a word is never split in two
const LABEL_MAX_SCALE = 1.35;
const LABEL_MIN_SHRINK = 0.75;

/**
 * Two to four exclusive views of the same content, with a sliding thumb on
 * surface-sunken (iOS-style on both platforms, keeping the 48dp target). A
 * finger can glide along it with the thumb (components/glide).
 */
export function SegmentedControl<T extends string>({ options, value, onChange, label, block }: SegmentedControlProps<T>) {
  const styles = useStyles();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const count = options.length;
  // Only equal segments have a thumb that moves
  const places = useMemo<GlidePlace[] | null>(() => (block && size.width ? slots(count, size.width, size.height, TRACK_PADDING, OPTION_GAP, I18nManager.isRTL) : null), [block, count, size]);
  const glide = useGlide({ places, at: index, onLand: (n) => onChange(options[n]!.value), testID: 'segmented-glide' });
  const slop = (sizes.targetMin - (OPTION_HEIGHT + TRACK_PADDING * 2)) / 2;

  return (
    <GestureDetector gesture={glide.gesture} touchAction="pan-y" userSelect="none">
      <View
        ref={glide.view}
        collapsable={false}
        accessibilityRole="radiogroup"
        {...arrowKeys('radio')}
        accessibilityLabel={label}
        onLayout={(e: LayoutChangeEvent) => {
          const { width, height } = e.nativeEvent.layout;
          setSize((was) => (was.width === width && was.height === height ? was : { width, height }));
        }}
        style={[styles.track, block && styles.block]}
      >
        {places?.[0] ? <GlideThumb glide={glide} place={places[0]} style={styles.thumb} testID="segmented-thumb" /> : null}
        {options.map((o, i) => {
          const on = o.value === value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              {...ariaChecked(on)}
              hitSlop={{ top: slop, bottom: slop }}
              onPress={() =>
                glide.press(() => {
                  if (on) return;
                  haptics.land();
                  onChange(o.value);
                })
              }
              style={[styles.option, block && styles.optionBlock, !block && on && styles.thumbStatic]}
            >
              <Text
                variant="label"
                color={i === glide.shown ? 'ink' : 'inkMuted'}
                align="center"
                numberOfLines={1}
                maxFontSizeMultiplier={LABEL_MAX_SCALE}
                adjustsFontSizeToFit={Platform.OS !== 'web'}
                minimumFontScale={LABEL_MIN_SHRINK}
              >
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </GestureDetector>
  );
}

const useStyles = makeStyles((t) => ({
  track: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    padding: TRACK_PADDING,
    gap: OPTION_GAP,
    borderRadius: t.radius.sm,
    backgroundColor: t.colors.surfaceSunken,
  },
  block: { alignSelf: 'stretch' },
  thumb: {
    borderRadius: OPTION_RADIUS,
    backgroundColor: t.colors.surfaceRaised,
    boxShadow: t.shadows.raised,
  },
  thumbStatic: { backgroundColor: t.colors.surfaceRaised, boxShadow: t.shadows.raised },
  option: {
    minHeight: OPTION_HEIGHT,
    paddingHorizontal: t.space[4],
    borderRadius: OPTION_RADIUS,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Equal segments centre their own label, so the side padding only keeps neighbours apart
  optionBlock: { flex: 1, minWidth: 0, paddingHorizontal: t.space[1] },
}));
