import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import type { GlidePlace } from '@/components/glide/glide';
import { FROM_LEFT, useGlide } from '@/components/glide/useGlide';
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
 * A finger can glide along them with the line (components/glide); where the row
 * is wider than the screen, one that begins on the current tab does, and any
 * other scrolls it.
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
  const [measured, setMeasured] = useState<Record<string, GlidePlace>>({});
  // Whoever draws the row can hand it a new list of the same tabs each time
  const ids = items.map((i) => i.id).join('|');
  const places = useMemo(() => {
    const all = ids.split('|').map((id) => measured[id]);
    return all.every((p) => p !== undefined) ? all : null;
  }, [ids, measured]);
  const place = places && measured[current];
  const [room, setRoom] = useState({ row: 0, screen: 0 });
  const wider = room.row > room.screen + 1;
  const rules = useMemo(() => ({ grip: wider }), [wider]);
  const glide = useGlide({ places, at: items.findIndex((i) => i.id === current), onLand: (n) => setCurrent(items[n]!.id), rules, onResize: 'slide', testID: 'section-tabs-glide' });
  const { goal, gap, wide, gapWide } = glide;
  const line = useAnimatedStyle(() => ({ transform: [{ translateX: goal.value + gap.value - LINE / 2 }, { scaleX: (wide.value + gapWide.value) / LINE }] }));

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
        // Nothing to scroll, nothing to take the finger
        scrollEnabled={wider || !room.row}
        onLayout={(e) => {
          const screen = e.nativeEvent.layout.width;
          setRoom((r) => (r.screen === screen ? r : { ...r, screen }));
        }}
        onContentSizeChange={(row) => setRoom((r) => (r.row === row ? r : { ...r, row }))}
      >
        <GestureDetector gesture={glide.gesture} touchAction={wider ? 'manipulation' : 'pan-y'} userSelect="none">
          <View ref={glide.view} collapsable={false} style={styles.row}>
            {items.map((it, i) => {
              const on = it.id === current;
              return (
                <Pressable
                  key={it.id}
                  accessibilityRole="tab"
                  accessibilityLabel={it.label}
                  accessibilityState={{ selected: on }}
                  {...ariaSelected(on)}
                  onLayout={(e) => {
                    const { x, y, width: w, height: h } = e.nativeEvent.layout;
                    offsets.current[it.id] = x;
                    setMeasured((p) => (p[it.id]?.x === x && p[it.id]?.w === w && p[it.id]?.h === h ? p : { ...p, [it.id]: { x, y, w, h } }));
                    // First layout of a current tab that is off screen: jump to it without animation.
                    if (pending.current === it.id) {
                      pending.current = null;
                      scrollTo(x, false);
                    }
                  }}
                  onPress={() =>
                    glide.press(() => {
                      if (on) return;
                      haptics.land();
                      setCurrent(it.id);
                    })
                  }
                  // The label alone can be narrower than 44pt / 48dp: half the gap on each side widens the target.
                  hitSlop={tabSlop}
                  style={[styles.tab, on && !place && styles.tabOn]}
                >
                  <Text variant="label" weight={on ? 600 : undefined} color={i === glide.shown ? 'ink' : 'inkMuted'} numberOfLines={1}>
                    {it.label}
                  </Text>
                </Pressable>
              );
            })}
            {place ? <Animated.View pointerEvents="none" style={[styles.line, FROM_LEFT, line]} testID="section-tabs-line" /> : null}
          </View>
        </GestureDetector>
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
  line: { position: 'absolute', bottom: 0, width: LINE, height: UNDERLINE, backgroundColor: t.colors.accent },
  tabOn: { borderBottomColor: t.colors.accent },
}));
