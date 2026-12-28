import { memo, useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { ScrollView, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { indexOf } from '@/quran/places';
import type { Part } from '../reading';
import { footFor, inSight, nextSpan, partsIn, type Span } from '../span';
import { FIRST, MORE, unit, unitCount, unitOf, units, type Unit } from '../units';
import { UnitView, type Shown } from './UnitView';

export interface VerseListProps {
  shown: Shown;
  /** The verse to open at, by its index. Another one needs another `key`: the list doesn't jump, it begins there. */
  start: number;
  /** The first and last verse in sight, by index, whenever they change. */
  onSeen: (first: number, last: number) => void;
  /** Always holds what is on the screen, to be looked at whenever someone likes. */
  view?: RefObject<readonly Part[]>;
  topInset?: number;
  bottomInset: number;
}

/**
 * The whole Quran, from any verse, in both directions. It begins with the verse asked for as its very first piece, so
 * opening in the middle of Al-Baqarah is as quick and as exact as opening Al-Fatihah. What comes before and after is
 * laid out a few windows ahead of someone, and what they left far behind is let go.
 *
 * Not a FlatList: on Android, adding above what someone reads moved it by verses, because a FlatList guesses the height
 * of what it hasn't drawn. Here everything that is laid out is there, so the phone itself keeps the first piece in sight
 * where it is (maintainVisibleContentPosition).
 */
export function VerseList({ shown, start, onSeen, view, topInset = 0, bottomInset }: VerseListProps) {
  const { mode } = shown;
  const count = unitCount(mode);
  const [span, setSpan] = useState<Span>(() => {
    const at = unitOf(mode, start);
    return [at, Math.min(count, at + FIRST[mode])];
  });
  const [foot, setFoot] = useState(0);
  const now = useRef({ span, opened: span[0], foot, heights: new Map<number, number>(), top: 0, window: 0, content: 0, scrolled: NaN, moving: false, was: span[0], wasTop: 0, settled: false, said: '' });
  const n = now.current;
  // More above, or less: the phone moves the list along, and only its next word on where it stands is true again
  if (n.span[0] !== span[0]) Object.assign(n, { moving: true, scrolled: NaN, was: n.span[0], wasTop: n.top });
  n.span = span;
  n.foot = foot;
  const say = useRef(onSeen);
  say.current = onSeen;

  const look = useCallback(() => {
    const [from, to] = n.span;
    const heights: number[] = [];
    for (let at = from; at < to; at++) {
      const height = n.heights.get(at);
      if (height === undefined) return;
      heights.push(height);
    }
    if (!n.window) return;
    // What it last said may be from before the latest pieces were laid out
    const height = heights.reduce((sum: number, h) => sum + h, topInset + bottomInset + n.foot);
    const is = (said: number) => Math.abs(height - said) <= 2 + heights.length / 10;
    if (!is(n.content) || (n.moving && !is(n.scrolled))) return;
    n.moving = false;
    if (to === count && from <= n.opened) {
      const room = footFor(heights.slice(n.opened - from).reduce((sum, h) => sum + h, 0), n.window - topInset, bottomInset);
      if (room > n.foot) return setFoot(room);
    }
    const at = { span: n.span, heights, top: n.top - topInset, window: n.window, count, more: MORE[mode], foot: n.foot };
    const seen = inSight(at);
    if (view) view.current = partsIn(at, n.window - topInset - bottomInset);
    if (seen && n.said !== String(seen)) {
      n.said = String(seen);
      const [first, last] = [unit(mode, seen[0]), unit(mode, seen[1])];
      say.current(indexOf({ surah: first.surah, verse: first.from }), indexOf({ surah: last.surah, verse: last.to }));
    }
    const next = nextSpan(at);
    // Nothing above while the page is still sliding in: Android may not have it on the screen yet, and then moves nothing along
    setSpan(n.settled || next[0] >= from ? next : [from, next[1]]);
  }, [n, mode, count, view, topInset, bottomInset]);
  useEffect(() => {
    const timer = setTimeout(() => {
      n.settled = true;
      look();
    }, SLIDE_MS);
    return () => clearTimeout(timer);
  }, [n, look]);

  // Should the phone ever not have moved it along, it is moved from here
  const scroller = useRef<ScrollView>(null);
  useEffect(() => {
    const { was, wasTop: top } = n;
    if (was === span[0]) return undefined;
    const timer = setTimeout(() => {
      if (!n.moving) return;
      let by = 0;
      for (let at = Math.min(was, span[0]); at < Math.max(was, span[0]); at++) by += n.heights.get(at) ?? 0;
      scroller.current?.scrollTo({ y: Math.max(0, was > span[0] ? top + by : top - by), animated: false });
    }, UNMOVED_MS);
    return () => clearTimeout(timer);
  }, [n, span]);

  const onScroll = useCallback(
    ({ nativeEvent: e }: NativeSyntheticEvent<NativeScrollEvent>) => {
      Object.assign(n, { top: e.contentOffset.y, window: e.layoutMeasurement.height, content: e.contentSize.height, scrolled: e.contentSize.height, settled: true });
      look();
    },
    [n, look]
  );
  const onHeight = useCallback(
    (at: number, height: number) => {
      n.heights.set(at, height);
      look();
    },
    [n, look]
  );
  return (
    <ScrollView
      ref={scroller}
      testID="verses"
      maintainVisibleContentPosition={KEEP_PLACE}
      scrollEventThrottle={16}
      onScroll={onScroll}
      onMomentumScrollEnd={onScroll}
      onScrollEndDrag={onScroll}
      onLayout={(e) => {
        n.window = e.nativeEvent.layout.height;
        look();
      }}
      onContentSizeChange={(_, height) => {
        n.content = height;
        look();
      }}
      contentContainerStyle={{ paddingTop: topInset, paddingBottom: bottomInset + foot }}
    >
      {units(mode, ...span).map((u) => (
        <Piece key={u.at} at={u.at} unit={u} shown={shown} onHeight={onHeight} />
      ))}
    </ScrollView>
  );
}

const KEEP_PLACE = { minIndexForVisible: 0 };
/** A page slides in for about 350 ms. */
const SLIDE_MS = 500;
const UNMOVED_MS = 200;

/** A piece that the phone knows as one view, so it can keep it in its place. */
const Piece = memo(
  function Piece({ at, unit: u, shown, onHeight }: { at: number; unit: Unit; shown: Shown; onHeight: (at: number, height: number) => void }) {
    return (
      <View collapsable={false} testID={`piece-${at}`} onLayout={(e: LayoutChangeEvent) => onHeight(at, e.nativeEvent.layout.height)}>
        <UnitView unit={u} shown={shown} />
      </View>
    );
  },
  // The same number is the same piece; `units` makes new objects each time
  (a, b) => a.at === b.at && a.shown === b.shown && a.onHeight === b.onHeight
);
