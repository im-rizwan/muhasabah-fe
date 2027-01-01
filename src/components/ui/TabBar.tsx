import { useMemo, useState } from 'react';
import { I18nManager, Platform, Pressable, useWindowDimensions, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { slots, type GlidePlace } from '@/components/glide/glide';
import { GlideThumb } from '@/components/glide/GlideThumb';
import { useGlide } from '@/components/glide/useGlide';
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
// The pill grows this much under a finger
const PILL_GROWS = 0.05;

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
 * (see the (tabs) layout and useTabBarInset). A finger can glide along it: the
 * pill goes with it, and the tab it is let go on opens (components/glide).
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
  // The pill behind the open tab goes with a finger along the bar, and slides to a tab that is pressed. Until the bar
  // has been measured the tab draws its own.
  const count = items.length;
  const places = useMemo<GlidePlace[] | null>(() => (width ? slots(count, width - 2, TAB_BAR_HEIGHT - 2, BAR_PADDING, TAB_GAP, I18nManager.isRTL) : null), [count, width]);
  const index = items.findIndex((i) => i.id === selected);
  const choose = (id: string) => {
    if (value === undefined) setInner(id);
    onChange?.(id);
  };
  const glide = useGlide({ places, at: index, onLand: (n) => choose(items[n]!.id), testID: 'tab-bar-glide' });
  const android = (platform ?? (Platform.OS === 'android' ? 'android' : 'ios')) === 'android';

  return (
    <GestureDetector gesture={glide.gesture} touchAction="pan-y" userSelect="none">
      <View
        ref={glide.view}
        collapsable={false}
        accessibilityRole={web ? undefined : android ? 'tablist' : 'tabbar'}
        {...(web ? { role: 'navigation' } : null)}
        accessibilityLabel="Main"
        style={[styles.bar, style]}
        onLayout={(e) => {
          setWidth(e.nativeEvent.layout.width);
          onLayout?.(e);
        }}
      >
        {places?.[0] && index >= 0 ? <GlideThumb glide={glide} place={places[0]} grows={PILL_GROWS} stretches style={styles.pill} testID="tab-bar-pill" /> : null}
        {items.map((item, i) => {
          const on = item.id === selected;
          // Under a finger that glides, the tab it is on looks open already
          const lit = i === glide.shown;
          const fg = lit ? 'accentInk' : 'inkMuted';
          return (
            <Pressable
              key={item.id}
              accessibilityRole={android ? 'tab' : 'button'}
              accessibilityLabel={item.label}
              accessibilityState={{ selected: on }}
              {...(web ? { 'aria-current': on ? 'page' : undefined } : null)}
              accessibilityShowsLargeContentViewer
              accessibilityLargeContentTitle={item.label}
              onPress={() =>
                glide.press(() => {
                  if (!on) haptics.land();
                  choose(item.id);
                })
              }
              style={({ pressed }) => [styles.tab, pressed && !on && !glide.gliding && styles.pressed, on && !places && styles.on]}
            >
              <Icon name={item.icon} color={fg} />
              <Text
                variant="caption"
                color={fg}
                weight={lit ? 600 : 500}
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
    </GestureDetector>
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
  pill: { borderRadius: t.radius.full, backgroundColor: t.colors.accentSoft },
  label: { textAlign: 'center' },
}));
