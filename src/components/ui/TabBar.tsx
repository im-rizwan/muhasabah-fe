import { useState } from 'react';
import { Platform, Pressable, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { makeStyles, useTheme } from '@/theme';
import { RIPPLE_ON_SURFACE, withAlpha } from '@/utils/color';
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
  /** Both platforms draw the same floating capsule; Android adds an accent ripple. */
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
// Labels grow a little with the system text size: only as far as the longest of five still fits
// its slot on a small phone, so all of them stay one size.
const LABEL_MAX_SCALE = 1.25;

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
  const web = Platform.OS === 'web';
  const android = (platform ?? (Platform.OS === 'android' ? 'android' : 'ios')) === 'android';

  return (
    <View
      accessibilityRole={web ? undefined : android ? 'tablist' : 'tabbar'}
      {...(web ? { role: 'navigation' } : null)}
      accessibilityLabel="Main"
      style={[styles.bar, style]}
      onLayout={onLayout}
    >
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
            android_ripple={android ? { color: withAlpha(theme.colors.accent, RIPPLE_ON_SURFACE), borderless: false } : undefined}
            onPress={() => {
              if (!on) haptics.selection();
              if (value === undefined) setInner(item.id);
              onChange?.(item.id);
            }}
            style={[styles.tab, on && styles.on]}
          >
            <Icon name={item.icon} color={fg} />
            <Text
              variant="caption"
              color={fg}
              weight={on ? 600 : 500}
              numberOfLines={1}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={LABEL_MAX_SCALE}
              style={styles.label}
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
    // Keeps the ripple inside the pill
    overflow: 'hidden',
  },
  on: { backgroundColor: t.colors.accentSoft },
  label: { fontSize: LABEL_SIZE, lineHeight: LABEL_LINE, textAlign: 'center' },
}));
