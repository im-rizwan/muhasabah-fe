import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View, type AccessibilityActionEvent, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector, PointerType, type GestureStateManager, type GestureTouchEvent } from 'react-native-gesture-handler';
import Animated, { measure, runOnJS, scrollTo, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { PageScrollContext } from '@/components/layout/page-scroll';
import { gripKeys, LIST_ITEM } from '@/components/web/aria';
import { ownTouches } from '@/components/web/own-touches';
import { makeStyles, useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';
import { edgeSpeed, orderWith, topOf, wholeOf, type Tall } from './drag-list';
import { Text } from './Text';

/** What a row spreads on what a press opens, so a screen reader can move it too. */
export interface MoveActions {
  accessibilityActions?: { name: string; label: string }[];
  onAccessibilityAction?: (e: AccessibilityActionEvent) => void;
}

export interface DragRow {
  key: string;
  /** What it is called; null for a landmark, which nobody moves. */
  name: string | null;
  render: (moves: MoveActions) => ReactNode;
}

export interface DragListProps {
  rows: readonly DragRow[];
  /** The new order, and the row that was moved. */
  onOrder: (keys: string[], moved: string) => void;
  /** Where a row stands, said after a move by a key or a screen reader: "After Asr". */
  whereIn: (keys: readonly string[], key: string) => string;
  label: string;
}

const WEB = Platform.OS === 'web';
/** At rest this long on a row, away from its grip, and it lifts (as on the day's bar). On the web only the grip lifts: a finger held on a row there is the browser's. */
const HOLD_MS = 350;
const GRIP = 48;
const SLIDE_MS = 170;
const LANDS_MS = 160;
/** What a finger is doing with the list. Lives on the UI thread. */
interface Carry {
  key: string | null;
  finger: number;
  /** Where the finger was, and is, on the screen; where the row stood then. */
  y0: number;
  y: number;
  top0: number;
  /** The page: where it was, where it is now, and the ends of what is seen of it. */
  page0: number;
  page: number;
  top: number;
  foot: number;
  /** The order before, to go back to when the touch is taken away. */
  was: string[];
  loop: number;
}
/** A mouse over the grip sees that it can be taken. */
const GRABS = { cursor: 'grab' } as object;
const nobody = (): Carry => ({ key: null, finger: -1, y0: 0, y: 0, top0: 0, page0: 0, page: 0, top: 0, foot: 0, was: [], loop: 0 });

/**
 * Rows to put in order. The grip at the end of a row takes it at once, with no
 * waiting and whatever way the finger goes; a finger that rests on the row
 * itself lifts it as well. The others make room, and near an end of the page
 * the page moves on. On the web the grip takes the arrow keys, and to a screen
 * reader every row has "Move up" and "Move down".
 *
 * Rows are drawn in the order they came in and shifted from there on the UI
 * thread, so nothing jumps when a row is let go.
 */
export function DragList({ rows, onOrder, whereIn, label }: DragListProps) {
  const styles = useStyles();
  const { reduceMotion } = useTheme();
  const page = useContext(PageScrollContext);
  const keys = rows.map((r) => r.key);
  const said = keys.join('|');

  /** The order the rows are drawn in; where each is seen is `order`. */
  const [base, setBase] = useState<readonly string[]>(keys);
  const baseV = useSharedValue<readonly string[]>(keys);
  const order = useSharedValue<readonly string[]>(keys);
  const tall = useSharedValue<Tall>({});
  const carry = useSharedValue<Carry>(nobody());
  const lifted = useSharedValue<string | null>(null);
  const top = useSharedValue(0);
  const nodes = useRef(new Map<string, View | null>());
  const heights = useRef<Tall>({});
  const [words, setWords] = useState('');
  const latest = useRef({ keys, onOrder, whereIn, rows });
  latest.current = { keys, onOrder, whereIn, rows };

  /** Draws the rows in this order from now on, with nothing shifted. */
  const settle = useCallback((to: readonly string[]) => setBase(to), []);
  const same = base.length === keys.length && keys.every((k) => base.includes(k));
  useEffect(() => {
    // One came or went: the shifts are over. Otherwise they go to where the new order has them
    if (!same) settle(latest.current.keys);
    else order.value = latest.current.keys;
  }, [said, same, order, settle]);
  useLayoutEffect(() => {
    baseV.value = base;
    order.value = base;
    // In a browser the rows are drawn again before a style of the next frame comes: none is seen out of its place
    if (WEB) for (const node of nodes.current.values()) (node as unknown as HTMLElement | null)?.style?.setProperty('transform', 'translateY(0px)');
  }, [base, baseV, order]);

  const measured = useCallback(
    (key: string, height: number) => {
      if (heights.current[key] === height) return;
      heights.current = { ...heights.current, [key]: height };
      tall.value = heights.current;
    },
    [tall]
  );

  /** By a key or a screen reader. */
  const move = useCallback(
    (key: string, way: -1 | 1) => {
      const { keys: now, onOrder: tell, whereIn: where, rows: all } = latest.current;
      const at = now.indexOf(key);
      const to = at + way;
      const name = all[at]?.name ?? '';
      const say = (what: string) => {
        if (WEB) setWords(what);
        else AccessibilityInfo.announceForAccessibility(what);
      };
      if (to < 0 || to >= now.length) return say(`${name} is ${way < 0 ? 'first' : 'last'} already`);
      const next = [...now];
      [next[at], next[to]] = [next[to]!, next[at]!];
      tell(next, key);
      // Read in the order in which they are drawn, so that has to be right at once
      settle(next);
      say(`${name}: ${where(next, key)}`);
      if (WEB)
        requestAnimationFrame(() => {
          const grip = (nodes.current.get(key) as unknown as HTMLElement | null)?.querySelector<HTMLElement>('[data-grip]');
          grip?.focus({ preventScroll: true });
          grip?.scrollIntoView?.({ block: 'nearest' });
        });
      return undefined;
    },
    [settle]
  );

  const taken = useCallback(() => haptics.held(), []);
  const passed = useCallback(() => haptics.pass(), []);
  const putDown = useCallback(
    (key: string, next: string[] | null) => {
      if (!next) return;
      haptics.mark();
      latest.current.onOrder(next, key);
      // A browser's Tab, and a screen reader's swipe, go by the order in which they are drawn
      if (WEB) setTimeout(() => settle(next), LANDS_MS + 40);
      else void AccessibilityInfo.isScreenReaderEnabled().then((on) => on && settle(next), () => undefined);
    },
    [settle]
  );

  // ── On the UI thread ───────────────────────────────────────────────────────

  const follow = useCallback(() => {
    'worklet';
    const c = carry.value;
    if (c.key === null) return;
    const last = wholeOf(order.value, tall.value) - (tall.value[c.key] ?? 0);
    top.value = Math.max(0, Math.min(last, c.top0 + c.y - c.y0 + c.page - c.page0));
    const next = orderWith(order.value, tall.value, c.key, top.value);
    if (next.join('|') === order.value.join('|')) return;
    order.value = next;
    runOnJS(passed)();
  }, [carry, order, tall, top, passed]);

  /** For as long as a row is carried: near an end the page goes on under it. */
  const run = useCallback(() => {
    'worklet';
    carry.value.loop += 1;
    const mine = carry.value.loop;
    let before = 0;
    const tick = (t: number) => {
      const c = carry.value;
      if (c.key === null || c.loop !== mine || !page) return;
      const dt = before ? Math.min(0.05, (t - before) / 1000) : 0;
      before = t;
      const speed = edgeSpeed(c.y, c.top, c.foot);
      const most = Math.max(0, page.long.value - page.seen.value);
      const to = Math.max(0, Math.min(most, c.page + speed * dt));
      if (to !== c.page) {
        c.page = to;
        scrollTo(page.ref, 0, to, false);
        follow();
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [carry, page, follow]);

  const lift = useCallback(
    (key: string, finger: number, y: number) => {
      'worklet';
      const c = carry.value;
      if (c.key !== null || tall.value[key] === undefined) return false;
      const seen = page ? measure(page.ref) : null;
      c.key = key;
      c.finger = finger;
      c.y0 = y;
      c.y = y;
      c.top0 = topOf(order.value, tall.value, key);
      c.was = [...order.value];
      c.page = page ? page.at.value : 0;
      c.page0 = c.page;
      c.top = page && seen ? seen.pageY + page.top : 0;
      c.foot = page && seen ? seen.pageY + seen.height - page.foot : 0;
      top.value = c.top0;
      lifted.value = key;
      runOnJS(taken)();
      if (seen) run();
      return true;
    },
    [carry, tall, order, page, top, lifted, taken, run]
  );
  const drag = useCallback(
    (key: string, finger: number, y: number) => {
      'worklet';
      const c = carry.value;
      if (c.key !== key || c.finger !== finger) return;
      c.y = y;
      follow();
    },
    [carry, follow]
  );
  /** `keep`: the finger lifted. Else the touch was taken away, and it all goes back. */
  const drop = useCallback(
    (key: string, keep: boolean) => {
      'worklet';
      const c = carry.value;
      if (c.key !== key) return;
      if (!keep) order.value = c.was;
      const now = [...order.value];
      const moved = now.join('|') !== c.was.join('|');
      c.key = null;
      c.finger = -1;
      const calm = reduceMotion;
      top.value = withTiming(topOf(now, tall.value, key), { duration: calm ? 0 : LANDS_MS }, () => {
        if (lifted.value === key && carry.value.key === null) lifted.value = null;
      });
      runOnJS(putDown)(key, moved ? now : null);
    },
    [carry, order, tall, top, lifted, reduceMotion, putDown]
  );

  const holds = useCallback(
    (key: string, finger: number) => {
      'worklet';
      return carry.value.key === key && carry.value.finger === finger;
    },
    [carry]
  );
  const hands = useMemo<Hands>(() => ({ lift, drag, holds, drop }), [lift, drag, holds, drop]);
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const ways = (key: string): MoveActions => ({
    accessibilityActions: [
      { name: 'up', label: 'Move up' },
      { name: 'down', label: 'Move down' },
    ],
    onAccessibilityAction: ({ nativeEvent: { actionName } }) => {
      if (actionName === 'up') move(key, -1);
      if (actionName === 'down') move(key, 1);
    },
  });

  return (
    <View accessibilityRole="list" accessibilityLabel={label} testID="drag-list">
      {base.map((key) => {
        const row = byKey.get(key);
        if (!row) return null;
        return (
          <Row
            key={key}
            id={key}
            name={row.name}
            first={keys[0] === key}
            shifts={{ baseV, order, tall, lifted, top }}
            hands={hands}
            onNode={(node) => nodes.current.set(key, node)}
            onTall={measured}
            onMove={(way) => move(key, way)}
          >
            {row.render(row.name === null || WEB ? {} : ways(key))}
          </Row>
        );
      })}
      {WEB ? (
        <Text style={styles.unseen} accessibilityLiveRegion="polite">
          {words}
        </Text>
      ) : null}
    </View>
  );
}

interface Hands {
  /** False while another row is carried. */
  lift: (key: string, finger: number, y: number) => boolean;
  holds: (key: string, finger: number) => boolean;
  drag: (key: string, finger: number, y: number) => void;
  drop: (key: string, keep: boolean) => void;
}
interface Shifts {
  baseV: SharedValue<readonly string[]>;
  order: SharedValue<readonly string[]>;
  tall: SharedValue<Tall>;
  lifted: SharedValue<string | null>;
  top: SharedValue<number>;
}

interface RowProps {
  id: string;
  name: string | null;
  first: boolean;
  shifts: Shifts;
  hands: Hands;
  onNode: (node: View | null) => void;
  onTall: (key: string, height: number) => void;
  onMove: (way: -1 | 1) => void;
  children: ReactNode;
}

function Row({ id, name, first, shifts: { baseV, order, tall, lifted, top }, hands, onNode, onTall, onMove, children }: RowProps) {
  const styles = useStyles();
  const theme = useTheme();
  const calm = theme.reduceMotion;
  const shift = useSharedValue(0);

  // Where the order has it, from where it is drawn. A carried one follows the finger instead, and ends here
  useAnimatedReaction(
    () => ({ base: baseV.value, to: topOf(order.value, tall.value, id) - topOf(baseV.value, tall.value, id) }),
    (now, was) => {
      if (was && was.base === now.base && was.to === now.to) return;
      // Drawn anew, it stands there already
      shift.value = calm || !was || was.base !== now.base || lifted.value === id ? now.to : withTiming(now.to, { duration: SLIDE_MS });
    },
    [calm, id]
  );
  const moved = useAnimatedStyle(() => {
    const up = lifted.value === id;
    return { zIndex: up ? 2 : 0, transform: [{ translateY: up ? top.value - topOf(baseV.value, tall.value, id) : shift.value }] };
  }, [id]);
  const over = useAnimatedStyle(() => ({ opacity: lifted.value === id ? 1 : 0 }), [id]);

  const { lift, drag, holds, drop } = hands;
  /** The grip takes a finger as it comes down, before the page can. On an iPhone the page would otherwise have it at the first slow or slanted move. */
  const grip = useMemo(() => {
    const down = (e: GestureTouchEvent, manager: GestureStateManager) => {
      'worklet';
      const touch = e.changedTouches[0];
      // Enter and Space on the web come as a tap in the middle: they have no part in a drag
      if (!touch || e.pointerType === PointerType.KEY) return manager.fail();
      if (!lift(id, touch.id, touch.absoluteY)) return undefined;
      return manager.activate();
    };
    const move = (e: GestureTouchEvent) => {
      'worklet';
      for (const t of e.changedTouches) drag(id, t.id, t.absoluteY);
    };
    const up = (e: GestureTouchEvent, manager: GestureStateManager) => {
      'worklet';
      for (const t of e.changedTouches) {
        if (!holds(id, t.id)) continue;
        drop(id, true);
        manager.end();
      }
    };
    const lost = () => {
      'worklet';
      drop(id, false);
    };
    return Gesture.Manual().withTestId(`grip-${id}`).shouldCancelWhenOutside(false).onTouchesDown(down).onTouchesMove(move).onTouchesUp(up).onTouchesCancelled(lost).onFinalize(lost);
  }, [id, lift, drag, holds, drop]);
  const hold = useMemo(
    () =>
      Gesture.Pan()
        .withTestId(`hold-${id}`)
        .enabled(!WEB && name !== null)
        .maxPointers(1)
        .activateAfterLongPress(HOLD_MS)
        .shouldCancelWhenOutside(false)
        .onStart((e) => {
          'worklet';
          lift(id, 0, e.absoluteY);
        })
        .onUpdate((e) => {
          'worklet';
          drag(id, 0, e.absoluteY);
        })
        .onEnd((_, well) => {
          'worklet';
          drop(id, well);
        })
        .onFinalize(() => {
          'worklet';
          drop(id, false);
        }),
    [id, name, lift, drag, drop]
  );

  // In a browser a finger on the grip would scroll the page after all, or bring up a menu
  const handle = useRef<View>(null);
  useEffect(() => ownTouches(handle.current, () => true), []);
  const tallNow = (e: LayoutChangeEvent) => onTall(id, e.nativeEvent.layout.height);
  if (name === null)
    return (
      <Animated.View ref={onNode} collapsable={false} onLayout={tallNow} style={[styles.row, moved]}>
        {children}
      </Animated.View>
    );
  return (
    <Animated.View ref={onNode} collapsable={false} onLayout={tallNow} style={[styles.row, !first && styles.line, moved]} {...LIST_ITEM} testID={`drag-row-${id}`}>
      <Animated.View pointerEvents="none" style={[styles.over, over]} />
      <GestureDetector gesture={hold} touchAction="auto" userSelect="auto">
        <View style={styles.words} collapsable={false}>
          {children}
        </View>
      </GestureDetector>
      <GestureDetector gesture={grip}>
        <View ref={handle} collapsable={false} style={[styles.grip, WEB && GRABS]} testID={`grip-of-${id}`} {...gripKeys({ label: `Move ${name}`, onMove })}>
          <View style={styles.bars}>
            <View style={styles.barLine} />
            <View style={styles.barLine} />
            <View style={styles.barLine} />
          </View>
        </View>
      </GestureDetector>
    </Animated.View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'stretch', backgroundColor: t.colors.surface },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.colors.line },
  over: { ...StyleSheet.absoluteFill, backgroundColor: t.colors.surface, boxShadow: t.shadows.overlay },
  words: { flex: 1, minWidth: 0 },
  // 48 wide and as high as its row: a thumb finds it without looking
  grip: { width: GRIP, alignItems: 'center', justifyContent: 'center' },
  bars: { gap: 4 },
  barLine: { width: 18, height: 2, borderRadius: 1, backgroundColor: t.colors.inkMuted },
  unseen: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
}));
