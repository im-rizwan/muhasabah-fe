import { useEffect } from 'react';
import { I18nManager, Platform, Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { interpolate, interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useReturns } from '@/components/motion/useInFront';
import { colors, makeStyles, useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';
import { Icon } from './Icon';
import { Text } from './Text';
import { useControllable } from './useControllable';
import { ariaChecked, spacePresses } from '@/components/web/aria';

export type SwitchPlatform = 'ios' | 'android';

export interface SwitchProps {
  /** Names the setting, not the state: "Prayer time reminders". Also the accessible name. */
  label: string;
  /** Says plainly what the setting does; read as the hint. */
  description?: string;
  /** Controlled state. Leave out and use `defaultChecked` to let the switch keep its own. */
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (checked: boolean) => void;
  disabled?: boolean;
  /** Track shape. Defaults to the platform the app runs on (web draws the iOS shape). */
  platform?: SwitchPlatform;
  style?: StyleProp<ViewStyle>;
}

// .mh-switchrow keeps the row readable on wide screens.
const ROW_MAX_WIDTH = 420;
// iOS: 51×31 track, 27px thumb inset 2px, travels 20px. The thumb is the
// native switch's light knob in every theme (web reference: #fdfcf9).
const IOS = { width: 51, height: 31, thumb: 27, inset: 2, ring: 1 } as const;
const IOS_THUMB = colors.light.surfaceRaised;
// Android (M3): 52×32 track with a 2px outline; a 16px thumb at 8px off grows
// to a 24px thumb at 4px/24px on, carrying a 16px check.
const ANDROID = { width: 52, height: 32, ring: 2, offSize: 16, offInset: 8, onSize: 24, onTop: 4, onStart: 24, check: 16 } as const;
const DISABLED_OPACITY = 0.5;

function defaultPlatform(): SwitchPlatform {
  return Platform.OS === 'android' ? 'android' : 'ios';
}

/**
 * An on/off setting that takes effect immediately, drawn in the platform's own
 * switch shape and tinted `accent`. The whole row toggles, and it announces as
 * a switch with its on/off state.
 */
export function Switch({ label, description, checked, defaultChecked = false, onChange, disabled = false, platform, style }: SwitchProps) {
  const styles = useStyles();
  const [on, setOn] = useControllable(checked, defaultChecked, onChange);
  const returns = useReturns();

  const toggle = () => {
    haptics.selection();
    setOn(!on);
  };

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={description}
      accessibilityState={{ checked: on, disabled }}
      {...ariaChecked(on)}
      {...spacePresses(disabled)}
      disabled={disabled}
      onPress={toggle}
      style={[styles.row, style]}
    >
      <View style={styles.text}>
        <Text color={disabled ? 'inkDisabled' : 'ink'}>{label}</Text>
        {description ? (
          <Text variant="caption" color={disabled ? 'inkDisabled' : 'inkMuted'}>
            {description}
          </Text>
        ) : null}
      </View>
      <Track key={returns} on={on} disabled={disabled} shape={platform ?? defaultPlatform()} />
    </Pressable>
  );
}

function Track({ on, disabled, shape }: { on: boolean; disabled: boolean; shape: SwitchPlatform }) {
  const theme = useTheme();
  const styles = useStyles();
  const c = theme.colors;

  const progress = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    const target = on ? 1 : 0;
    progress.value = theme.reduceMotion ? target : withTiming(target, { duration: theme.duration.base, easing: theme.easing.standard });
  }, [on, progress, theme]);

  const dir = I18nManager.isRTL ? -1 : 1;
  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.value, [0, 1], [c.surfaceSunken, c.accent]),
    borderColor: interpolateColor(progress.value, [0, 1], [c.lineStrong, c.accent]),
  }));
  const iosThumb = useAnimatedStyle(() => ({
    transform: [{ translateX: dir * progress.value * (IOS.width - IOS.thumb - IOS.inset * 2) }],
  }));
  const androidThumb = useAnimatedStyle(() => {
    const size = interpolate(progress.value, [0, 1], [ANDROID.offSize, ANDROID.onSize]);
    return {
      width: size,
      height: size,
      top: interpolate(progress.value, [0, 1], [ANDROID.offInset, ANDROID.onTop]) - ANDROID.ring,
      transform: [{ translateX: dir * progress.value * (ANDROID.onStart - ANDROID.offInset) }],
      backgroundColor: interpolateColor(progress.value, [0, 1], [c.lineStrong, c.onAccent]),
    };
  });

  return shape === 'android' ? (
    <Animated.View style={[styles.track, styles.androidTrack, disabled && styles.disabled, trackStyle]}>
      <Animated.View style={[styles.androidThumb, androidThumb]}>
        {on ? <Icon name="check" size={ANDROID.check} color="accent" /> : null}
      </Animated.View>
    </Animated.View>
  ) : (
    <Animated.View style={[styles.track, styles.iosTrack, disabled && styles.disabled, trackStyle]}>
      <Animated.View testID="switch-knob" style={[styles.iosThumb, iosThumb]} />
    </Animated.View>
  );
}

const useStyles = makeStyles((t) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: t.space[4],
    minHeight: t.size.targetMin,
    maxWidth: ROW_MAX_WIDTH,
    alignSelf: 'stretch',
  },
  text: { flexShrink: 1 },
  track: { flexShrink: 0, borderRadius: t.radius.full },
  iosTrack: { width: IOS.width, height: IOS.height, borderWidth: IOS.ring },
  androidTrack: { width: ANDROID.width, height: ANDROID.height, borderWidth: ANDROID.ring },
  // Absolute children sit inside the border, so insets subtract the ring.
  iosThumb: {
    position: 'absolute',
    top: IOS.inset - IOS.ring,
    start: IOS.inset - IOS.ring,
    width: IOS.thumb,
    height: IOS.thumb,
    borderRadius: t.radius.full,
    backgroundColor: IOS_THUMB,
    boxShadow: t.shadows.overlay,
  },
  androidThumb: {
    position: 'absolute',
    start: ANDROID.offInset - ANDROID.ring,
    borderRadius: t.radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: DISABLED_OPACITY },
}));
