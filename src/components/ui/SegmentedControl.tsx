import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { makeStyles, size as sizes, useTheme } from '@/theme';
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
// On the web the track is measured as the page lays out and again whenever the window is resized:
// the thumb jumps to its place then, and slides only when the choice changes
const SNAP_ON_RESIZE = Platform.OS === 'web';

/**
 * Two to four exclusive views of the same content, with a sliding thumb on
 * surface-sunken (iOS-style on both platforms, keeping the 48dp target).
 */
export function SegmentedControl<T extends string>({ options, value, onChange, label, block }: SegmentedControlProps<T>) {
  const theme = useTheme();
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const segment = width ? (width - TRACK_PADDING * 2 - OPTION_GAP * (options.length - 1)) / options.length : 0;
  const x = useSharedValue(0);
  const sized = useRef(segment);

  useEffect(() => {
    const target = index * (segment + OPTION_GAP);
    // The first time it's simply there; sliding in from the first option would show a choice nobody made
    const resized = (SNAP_ON_RESIZE || !sized.current) && sized.current !== segment;
    sized.current = segment;
    x.value = theme.reduceMotion || !segment || resized ? target : withTiming(target, { duration: theme.duration.base, easing: theme.easing.standard });
  }, [index, segment, theme, x]);

  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const slop = (sizes.targetMin - (OPTION_HEIGHT + TRACK_PADDING * 2)) / 2;

  return (
    <View
      accessibilityRole="radiogroup"
      {...arrowKeys('radio')}
      accessibilityLabel={label}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.track, block && styles.block]}
    >
      {block && segment ? <Animated.View style={[styles.thumb, { width: segment }, thumb]} /> : null}
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            {...ariaChecked(on)}
            hitSlop={{ top: slop, bottom: slop }}
            onPress={() => {
              if (on) return;
              haptics.selection();
              onChange(o.value);
            }}
            style={[styles.option, block && styles.optionBlock, !block && on && styles.thumbStatic]}
          >
            <Text
              variant="label"
              color={on ? 'ink' : 'inkMuted'}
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
    position: 'absolute',
    top: TRACK_PADDING,
    bottom: TRACK_PADDING,
    left: TRACK_PADDING,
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
