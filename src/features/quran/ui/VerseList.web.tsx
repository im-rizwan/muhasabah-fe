import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { indexOf } from '@/quran/places';
import type { Part } from '../reading';
import { footFor } from '../span';
import { unitCount, unitOf, units } from '../units';
import { UnitView } from './UnitView';
import type { VerseListProps } from './VerseList';

export type { VerseListProps } from './VerseList';

const AHEAD = 24;
const BACK = 12;
/** More is added this many windows before someone gets there. */
const NEAR = 2;

/**
 * The browser's own list (see VerseList.tsx for what it does). React Native's can't add above what someone reads
 * without moving it; a page can, by scrolling as far as it grew before it is drawn again.
 */
export function VerseList({ shown, start, onSeen, view, topInset = 0, bottomInset }: VerseListProps) {
  const { mode } = shown;
  const [[from, to], setSpan] = useState(() => {
    const at = unitOf(mode, start);
    return [at, Math.min(unitCount(mode), at + AHEAD)] as const;
  });
  const opened = useRef(from).current;
  const [foot, setFoot] = useState(0);
  const under = useRef(foot);
  under.current = foot;
  const scroller = useRef<ScrollView>(null);
  const inner = useRef<View>(null);
  const seen = useRef(onSeen);
  seen.current = onSeen;
  const shownUnits = units(mode, from, to);
  const list = useRef(shownUnits);
  list.current = shownUnits;

  const look = useCallback(() => {
    const box = scroller.current?.getScrollableNode() as HTMLElement | undefined;
    const rows = (inner.current as unknown as HTMLElement | null)?.children;
    // Not laid out: another page covers it, or there is no window
    if (!box?.clientHeight || !rows?.length) return;
    const top = box.scrollTop;
    const end = top + box.clientHeight;
    let first = -1;
    let last = -1;
    const parts: Part[] = [];
    const edge = end - bottomInset;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i] as HTMLElement;
      const [a, b] = [row.offsetTop, row.offsetTop + row.offsetHeight];
      if (b > top && a < edge && b > a) parts.push({ at: list.current[i]!.at, from: Math.max(0, (top - a) / (b - a)), to: Math.min(1, (edge - a) / (b - a)) });
      // All of it in sight, or a third of the window of a longer one
      if ((a >= top && b <= end) || Math.min(b, end) - Math.max(a, top) >= box.clientHeight / 3) {
        if (first < 0) first = i;
        last = i;
      } else if (a > end) break;
    }
    if (view) view.current = parts;
    const [f, l] = [list.current[first], list.current[last]];
    if (f && l) seen.current(indexOf({ surah: f.surah, verse: f.from }), indexOf({ surah: l.surah, verse: l.to }));
    // Room under the last verse, so that the one someone opened can stand at the top even when little follows it
    const { offsetHeight: height } = inner.current as unknown as HTMLElement;
    const [has, ends] = [list.current[0]!.at, list.current.at(-1)!.at === unitCount(mode) - 1];
    if (ends && opened >= has) {
      const room = footFor(height - (rows[opened - has] as HTMLElement).offsetTop, box.clientHeight - topInset, bottomInset);
      if (room > under.current) return setFoot(room);
    }
    const below = topInset + height + bottomInset + under.current - end;
    if (below < box.clientHeight * NEAR) setSpan((s) => (s[1] < unitCount(mode) ? [s[0], Math.min(unitCount(mode), s[1] + AHEAD)] : s));
    // Not before the window is full: it can't be scrolled on past its own end
    if (top < box.clientHeight && below >= 0) setSpan((s) => (s[0] > 0 ? [Math.max(0, s[0] - BACK), s[1]] : s));
  }, [mode, opened, view, topInset, bottomInset]);

  // What was at the top stays there: while verses are added above it, and when some above it turn out taller (a font that
  // comes late in Safari, a window made narrower). Where each row stood is remembered, and the page scrolls as far as it moved
  /** Someone has moved it. Until then the verse that was opened belongs at the top, even if the window was smaller at first and grew. */
  const moved = useRef(false);
  const put = useRef(0);
  const stood = useRef<{ from: number; rows: { top: number; end: number }[] }>({ from, rows: [] });
  const keep = useCallback(() => {
    const box = scroller.current?.getScrollableNode() as HTMLElement | undefined;
    const rows = (inner.current as unknown as HTMLElement | null)?.children;
    if (!box?.clientHeight || !rows) return;
    const now = Array.from(rows, (r) => ({ top: (r as HTMLElement).offsetTop, end: (r as HTMLElement).offsetTop + (r as HTMLElement).offsetHeight }));
    const was = stood.current;
    const at = was.rows.findIndex((r) => r.end > box.scrollTop);
    const row = now[was.from + at - list.current[0]!.at];
    const mine = now[opened - list.current[0]!.at];
    if (!moved.current && mine) box.scrollTop = mine.top;
    else if (at >= 0 && row && row.top !== was.rows[at]!.top) box.scrollTop += row.top - was.rows[at]!.top;
    put.current = box.scrollTop;
    stood.current = { from: list.current[0]!.at, rows: now };
  }, [opened]);
  useLayoutEffect(keep);
  useEffect(() => {
    const box = scroller.current?.getScrollableNode() as HTMLElement | undefined;
    if (!box) return undefined;
    const hand = () => {
      moved.current = true;
    };
    for (const by of HANDS) box.addEventListener(by, hand, { passive: true });
    return () => {
      for (const by of HANDS) box.removeEventListener(by, hand);
    };
  }, []);
  const onScroll = useCallback(() => {
    const box = scroller.current?.getScrollableNode() as HTMLElement | undefined;
    // At its very end the browser may have pulled it back by itself
    if (box && Math.abs(box.scrollTop - put.current) > 1 && box.scrollTop < box.scrollHeight - box.clientHeight - 1) moved.current = true;
    look();
  }, [look]);
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined' || !inner.current) return undefined;
    const watch = new ResizeObserver(() => {
      keep();
      look();
    });
    watch.observe(inner.current as unknown as HTMLElement);
    watch.observe(scroller.current?.getScrollableNode() as HTMLElement);
    return () => watch.disconnect();
  }, [keep, look]);
  // The first look, and again after each addition: a tall window may need more at once
  useEffect(look, [look, from, to, foot]);

  return (
    <ScrollView ref={scroller} testID="verses" onScroll={onScroll} scrollEventThrottle={50} style={NO_ANCHOR} contentContainerStyle={{ paddingTop: topInset }}>
      <View ref={inner}>
        {shownUnits.map((u) => (
          <View key={u.at}>
            <UnitView unit={u} shown={shown} />
          </View>
        ))}
      </View>
      {/* A view and not padding: Safari doesn't scroll as far as padding under what overflows */}
      <View style={{ height: bottomInset + foot }} />
    </ScrollView>
  );
}

/** What someone moves a page with. */
const HANDS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
// Some browsers keep the place by themselves; both together would jump
const NO_ANCHOR = { flex: 1, overflowAnchor: 'none' } as object;
