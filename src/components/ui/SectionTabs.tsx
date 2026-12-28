import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { makeStyles, useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';
import { Text } from './Text';
import { useControllable } from './useControllable';
import { arrowKeys, ariaSelected } from '@/components/web/aria';

export interface SectionTabItem {
  id: string;
  /** One word: "Salah", "Quran", "Giving". */
  label: string;
}

export interface SectionTabsProps {
  items: SectionTabItem[];
  /** Controlled current section. Leave out and use `defaultValue` to let the tabs keep their own. */
  value?: string;
  /** Defaults to the first item. */
  defaultValue?: string;
  onChange?: (id: string) => void;
  /** Accessible name, usually the top-level tab's name ("Worship"). */
  label?: string;
  style?: StyleProp<ViewStyle>;
}

// .mh-stabs__tab: 44px tall, 2px underline. Android keeps 48dp targets.
const UNDERLINE = 2;
const HAIRLINE = 1;
/** The line that slides is drawn this wide and scaled, so moving it lays nothing out again. */
const LINE = 100;

/**
 * Moves between the sections inside one tab. A row of text tabs with an
 * `accent` underline on the current one; labels keep their full width and the
 * row scrolls sideways when they don't fit, keeping the current tab in view.
 */
export function SectionTabs({ items, value, defaultValue, onChange, label, style }: SectionTabsProps) {
  const theme = useTheme();
  const styles = useStyles();
  const [current, setCurrent] = useControllable(value, defaultValue ?? items[0]?.id ?? '', onChange);
  const tabSlop = { left: theme.space[5] / 2, right: theme.space[5] / 2 };
  const scroller = useRef<ScrollView>(null);
  const offsets = useRef<Record<string, number>>({});
  // The tab still to bring into view once its layout is known (on mount, or a
  // value that changes before the row has laid out).
  const pending = useRef<string | null>(null);
  const scrollTo = (x: number, animated: boolean) =>
    scroller.current?.scrollTo({ x: Math.max(0, x - theme.space[4]), animated });

  // Bring the current tab into view when it changes, including from outside the row.
  useEffect(() => {
    const x = offsets.current[current];
    if (x === undefined) {
      pending.current = current;
      return;
    }
    pending.current = null;
    scroller.current?.scrollTo({ x: Math.max(0, x - theme.space[4]), animated: !theme.reduceMotion });
  }, [current, theme]);

  // The underline slides to the current tab once the row has been measured; until then the tab draws its own
  const [places, setPlaces] = useState<Record<string, { x: number; width: number }>>({});
  const place = places[current];
  const x = useSharedValue(0);
  const width = useSharedValue(0);
  useEffect(() => {
    if (!place) return;
    const go = (to: number) => (theme.reduceMotion || width.value === 0 ? to : withTiming(to, { duration: theme.duration.base, easing: theme.easing.standard }));
    x.value = go(place.x + place.width / 2);
    width.value = go(place.width);
  }, [place, theme, x, width]);
  const line = useAnimatedStyle(() => ({ transform: [{ translateX: x.value - LINE / 2 }, { scaleX: width.value / LINE }] }));

  return (
    <View style={[styles.wrap, style]}>
      <View style={styles.hairline} />
      <ScrollView
        ref={scroller}
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityRole="tablist"
        {...arrowKeys('tab')}
        accessibilityLabel={label}
        contentContainerStyle={styles.row}
      >
        {items.map((it) => {
          const on = it.id === current;
          return (
            <Pressable
              key={it.id}
              accessibilityRole="tab"
              accessibilityLabel={it.label}
              accessibilityState={{ selected: on }}
              {...ariaSelected(on)}
              onLayout={(e) => {
                const { x, width: w } = e.nativeEvent.layout;
                offsets.current[it.id] = x;
                setPlaces((p) => (p[it.id]?.x === x && p[it.id]?.width === w ? p : { ...p, [it.id]: { x, width: w } }));
                // First layout of a current tab that is off screen: jump to it without animation.
                if (pending.current === it.id) {
                  pending.current = null;
                  scrollTo(x, false);
                }
              }}
              onPress={() => {
                if (on) return;
                haptics.selection();
                setCurrent(it.id);
              }}
              // The label alone can be narrower than 44pt / 48dp: half the gap on each side widens the target.
              hitSlop={tabSlop}
              style={[styles.tab, on && !place && styles.tabOn]}
            >
              <Text variant="label" weight={on ? 600 : undefined} color={on ? 'ink' : 'inkMuted'} numberOfLines={1}>
                {it.label}
              </Text>
            </Pressable>
          );
        })}
        {place ? <Animated.View pointerEvents="none" style={[styles.line, line]} testID="section-tabs-line" /> : null}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { alignSelf: 'stretch' },
  // The row's bottom hairline; the current tab's underline sits over it.
  hairline: { position: 'absolute', start: 0, end: 0, bottom: 0, height: HAIRLINE, backgroundColor: t.colors.line },
  row: { flexDirection: 'row', gap: t.space[5] },
  tab: {
    flexShrink: 0,
    justifyContent: 'center',
    minHeight: Platform.OS === 'android' ? t.size.targetMin : t.size.controlMd,
    borderBottomWidth: UNDERLINE,
    borderBottomColor: 'transparent',
  },
  line: { position: 'absolute', left: 0, bottom: 0, width: LINE, height: UNDERLINE, backgroundColor: t.colors.accent },
  tabOn: { borderBottomColor: t.colors.accent },
}));
