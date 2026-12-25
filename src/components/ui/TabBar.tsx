import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, useWindowDimensions, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { makeStyles, useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export interface TabBarItem {
  id: string;
  label: string;
  icon: IconName;
}

export interface TabBarProps {
  /** Three to five destinations, always labelled. */
  items: TabBarItem[];
  value?: string;
  defaultValue?: string;
  onChange?: (id: string) => void;
  /** Both platforms draw the same floating capsule; only their screen-reader roles differ. */
  platform?: 'ios' | 'android';
  style?: StyleProp<ViewStyle>;
  onLayout?: (event: LayoutChangeEvent) => void;
}

// .mh-tabbar: 6px padding inside a 1px line border, 2px between tabs, 56px tabs.
const BAR_PADDING = 6;
const TAB_GAP = 2;
const TAB_MIN_HEIGHT = 56;
const ICON_LABEL_GAP = 2;
// .mh-tab__label: 12/16, 500; 600 when selected.
const LABEL_SIZE = 12;
const LABEL_LINE = 16;
// Labels grow with the system text size up to twice, but only as far as the longest still fits its slot,
// so they all stay one size: "Worship" must not end up smaller than "Plan" beside it.
const LABEL_MAX_SCALE = 2;
// Someone who picks small text gets small labels, down to 10
const SMALLEST_SCALE = 0.85;
// The widest a letter runs on average in the 600 weight, as a part of the font size
const LETTER_WIDTH = 0.57;
// The pill stretches a little on its way, more for a longer way, and is itself again as it lands
const STRETCH = 0.16;
const STRETCH_FURTHER = 0.05;

function labelScale(barWidth: number, items: TabBarItem[], slotPadding: number): number {
  if (!barWidth || !items.length) return LABEL_MAX_SCALE;
  const slot = (barWidth - 2 - BAR_PADDING * 2 - TAB_GAP * (items.length - 1)) / items.length - slotPadding * 2;
  const longest = Math.max(...items.map((i) => i.label.length));
  return Math.min(LABEL_MAX_SCALE, Math.max(1, slot / (longest * LETTER_WIDTH * LABEL_SIZE)));
}

/** Height of the capsule at the default text size: padding, tab and the 1px border on each side. */
export const TAB_BAR_HEIGHT = TAB_MIN_HEIGHT + BAR_PADDING * 2 + 2;

/**
 * Top-level navigation on phones: a floating capsule of equal slots, the
 * selected tab in an accent-soft pill. No badges, ever. The consumer places it
 * (see the (tabs) layout and useTabBarInset).
 *
 * Roles: iOS (RN 0.81) gives `tablist` and `tab` no VoiceOver trait, so there
 * the capsule is a `tabbar` (VoiceOver says "tab, 2 of 4") and each tab a
 * `button` with its selected state, as React Navigation does. Android keeps
 * `tablist` / `tab`. At the largest text sizes a long press shows the label in
 * the iOS large content viewer. On the web (phone width) it is the page's main
 * navigation and marks the current page.
 */
export function TabBar({ items, value, defaultValue, onChange, platform, style, onLayout }: TabBarProps) {
  const theme = useTheme();
  const styles = useStyles();
  const [inner, setInner] = useState(defaultValue ?? items[0]?.id);
  const selected = value ?? inner;
  const [width, setWidth] = useState(0);
  // The size is worked out here, not left to maxFontSizeMultiplier: the phone remembers a text's measure without
  // that limit, so the first one, taken before the bar's width is known, would stay
  const { fontScale } = useWindowDimensions();
  const scale = Platform.OS === 'web' ? 1 : Math.min(Math.max(fontScale || 1, SMALLEST_SCALE), labelScale(width, items, theme.space[1]));
  const web = Platform.OS === 'web';
  // The pill behind the open tab slides to the next one. Until the bar has been measured the tab draws its own.
  const slot = width ? (width - 2 - BAR_PADDING * 2 - TAB_GAP * (items.length - 1)) / items.length : 0;
  const index = items.findIndex((i) => i.id === selected);
  const x = useSharedValue(0);
  const way = useSharedValue(1);
  const far = useSharedValue(0);
  const last = useRef({ index, slot });
  useEffect(() => {
    const before = last.current;
    last.current = { index, slot };
    const to = index * (slot + TAB_GAP);
    // It is put in its place when the bar is first measured or changes its width, and slides when a tab is chosen
    if (theme.reduceMotion || before.slot !== slot || before.index === index) {
      x.value = to;
      return;
    }
    const timing = { duration: theme.duration.slow, easing: theme.easing.standard };
    far.value = STRETCH + STRETCH_FURTHER * Math.abs(index - before.index);
    way.value = 0;
    way.value = withTiming(1, timing);
    x.value = withTiming(to, timing);
  }, [index, slot, theme, x, way, far]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { scaleX: 1 + far.value * 4 * way.value * (1 - way.value) }] }));
  const android = (platform ?? (Platform.OS === 'android' ? 'android' : 'ios')) === 'android';

  return (
    <View
      accessibilityRole={web ? undefined : android ? 'tablist' : 'tabbar'}
      {...(web ? { role: 'navigation' } : null)}
      accessibilityLabel="Main"
      style={[styles.bar, style]}
      onLayout={(e) => {
        setWidth(e.nativeEvent.layout.width);
        onLayout?.(e);
      }}
    >
      {slot > 0 && index >= 0 ? <Animated.View pointerEvents="none" style={[styles.pill, { width: slot }, pill]} testID="tab-bar-pill" /> : null}
      {items.map((item) => {
        const on = item.id === selected;
        const fg = on ? 'accentInk' : 'inkMuted';
        return (
          <Pressable
            key={item.id}
            accessibilityRole={android ? 'tab' : 'button'}
            accessibilityLabel={item.label}
            accessibilityState={{ selected: on }}
            {...(web ? { 'aria-current': on ? 'page' : undefined } : null)}
            accessibilityShowsLargeContentViewer
            accessibilityLargeContentTitle={item.label}
            onPress={() => {
              if (!on) haptics.selection();
              if (value === undefined) setInner(item.id);
              onChange?.(item.id);
            }}
            style={({ pressed }) => [styles.tab, pressed && !on && styles.pressed, on && slot === 0 && styles.on]}
          >
            <Icon name={item.icon} color={fg} />
            <Text
              variant="caption"
              color={fg}
              weight={on ? 600 : 500}
              numberOfLines={1}
              adjustsFontSizeToFit
              allowFontScaling={Platform.OS === 'web'}
              style={[styles.label, { fontSize: LABEL_SIZE * scale, lineHeight: LABEL_LINE * scale }]}
            >
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  bar: {
    flexDirection: 'row',
    padding: BAR_PADDING,
    gap: TAB_GAP,
    backgroundColor: t.colors.surfaceRaised,
    borderWidth: 1,
    borderColor: t.colors.line,
    borderRadius: t.radius.full,
    boxShadow: t.shadows.overlay,
  },
  tab: {
    flex: 1,
    flexBasis: 0,
    minWidth: 0,
    minHeight: TAB_MIN_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    gap: ICON_LABEL_GAP,
    paddingHorizontal: t.space[1],
    borderRadius: t.radius.full,
  },
  pressed: { backgroundColor: t.colors.surfaceSunken },
  on: { backgroundColor: t.colors.accentSoft },
  pill: { position: 'absolute', top: BAR_PADDING, bottom: BAR_PADDING, left: BAR_PADDING, borderRadius: t.radius.full, backgroundColor: t.colors.accentSoft },
  label: { textAlign: 'center' },
}));
