import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, useWindowDimensions, View, type AccessibilityActionEvent } from 'react-native';
import { Gesture, GestureDetector, PointerType } from 'react-native-gesture-handler';
import Animated, { Easing, interpolateColor, runOnJS, runOnUI, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { ariaSlider } from '@/components/web/aria';
import { makeStyles, useTheme, type Theme } from '@/theme';
import { decorativeSvgProps } from '@/utils/a11y';
import { withAlpha } from '@/utils/color';
import { haptics } from '@/utils/haptics';
import { keepEdgeSwipes } from '@/utils/system-bars';
import {
  BAR_HEIGHT, DOT, holdSim, kickSim, letGo, MIDDLE, moveSim, NAMES_TOP, newSim, planOf, SCROLL_FROM, SLIDE_FROM, stepSim, tapAt, upNext, WHOLE_HEIGHT, WHOLE_ROUND,
  type PieceState, type SlidePiece, type SlidePlan, type SlideSim,
} from './day-slide';
import { iconPaths } from './icons.generated';
import { openPiece } from './pieces';
import { Text } from './Text';

export interface DaySlideProps<P extends SlidePiece> {
  /** The day's things, in the order the day goes. */
  pieces: readonly P[];
  /** The same as pressing its circle in the list. */
  onPress: (piece: P) => void;
  /** A tap on the piece itself: the same as pressing its words in the list, which opens what there is to choose. */
  onOpen: (piece: P) => void;
  /** Top left: the prayer that comes next. */
  next: string | null;
  /** Top right: "7 left", "1 done today". The number rolls as it changes. */
  count: { number: number | null; words: string };
  /** The words once everything is done. */
  whole: { title: string; words: string };
}

/** What a finger can press, and what is seen of it. */
const BUTTON = 48;
const BUTTON_SEEN = 44;
const BUTTON_ICON = 20;
const UNDO_PATH = 'M8 5L4 9l4 4 M4 9h9.5a5.5 5.5 0 0 1 0 11H9';
/** After one thing is done, how long it stays before the next takes its place. */
const MOVE_ON_MS = 850;
/** A second press this soon is the same press. */
const LOCK_MS = 320;
/** A tap can take its time: only a slide or a scroll makes it something else. */
const TAP_MS = 5000;
/** On the web Enter and Space also come as a tap in the middle of the bar. They have a meaning of their own here (ariaSlider). */
const BY_KEY = PointerType.KEY;
const WHOLE_LOCK_MS = 1500;
/** The day closes up after its last wave. */
const WHOLE_BUZZ_MS = 480;
const SETTLE = Easing.bezier(0.3, 1.7, 0.45, 1);
/** A name longer than this takes the smaller title, in two lines. */
const LONG_NAME = 16;
/** The names under the bar grow this far with the system's text; the title over it says the chosen one at any size. */
const NAMES_GROW = 1.35;
/** Taller than any piece can get: what fills a piece is drawn whole and moved up in it. */
const FILL_HEIGHT = 220;

/**
 * The day as one bar you slide along. Each thing of the day is a piece of it,
 * the five prayers tall. The pieces grow under a finger, and the words over the
 * bar name the one it's on; the round button does it, and so does pulling the
 * piece up. A tap on a piece opens what its row in the list opens, to log it
 * another way or to change it. A done one fills, leaps, and a wave runs out
 * through the rest; when the last one is done they all close up into one.
 *
 * Everything in it can be done in the lists too, where each thing has its name
 * and a circle of its own: this shows the day, and is another way in. To a
 * screen reader the bar is one slider: a swipe moves along the day and says
 * where each thing stands, a double tap opens it, and what the round button does
 * is among its actions.
 */
export function DaySlide<P extends SlidePiece>({ pieces, onPress, onOpen, next, count, whole }: DaySlideProps<P>) {
  const styles = useStyles();
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const done = pieces.every((p) => p.state === 'done');
  const chosen = done ? null : (pieces.find((p) => p.id === picked) ?? upNext(pieces));
  /** Which way the words come in from. */
  const [from, setFrom] = useState(1);
  const locked = useRef(0);

  const move = useCallback(
    (id: string) => {
      const at = (which: string | undefined) => pieces.findIndex((p) => p.id === which);
      setFrom(at(id) < at(chosen?.id) ? -1 : 1);
      setPicked(id);
    },
    [pieces, chosen?.id]
  );

  const press = (id: string | undefined) => {
    const piece = pieces.find((p) => p.id === id);
    if (!piece?.action || Date.now() < locked.current) return;
    locked.current = Date.now() + LOCK_MS;
    if (piece.state === 'open' || piece.state === 'due') haptics.mark();
    setPicked(piece.id);
    onPress(piece);
  };

  const open = (id: string | undefined) => {
    const piece = pieces.find((p) => p.id === id);
    if (!piece?.options) return;
    // It stays the chosen one for as long as they are in it
    clearTimeout(later.current);
    onOpen(piece);
  };

  // A prayer's time comes in while they're here: it is what matters now
  const due = pieces.find((p) => p.state === 'due')?.id;
  const wasDue = useRef(due);
  useEffect(() => {
    if (due && wasDue.current !== due) setPicked(due);
    wasDue.current = due;
  }, [due]);

  // Done or taken back, here or in the lists: it is shown a moment, then what's next takes its place
  const before = useRef<Map<string, boolean> | null>(null);
  const latest = useRef(pieces);
  latest.current = pieces;
  const touched = useRef(false);
  const later = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [kick, setKick] = useState<{ id: string } | null>(null);
  useEffect(() => {
    const was = before.current;
    before.current = new Map(pieces.map((p) => [p.id, p.state === 'done']));
    if (!was) return;
    const changed = pieces.filter((p) => (was.get(p.id) ?? false) !== (p.state === 'done'));
    // Several at once were done elsewhere, or have only just been read
    if (changed.length !== 1 || pieces.filter((p) => !was.has(p.id)).length > 1) return;
    const piece = changed[0]!;
    clearTimeout(later.current);
    setPicked(piece.id);
    setKick({ id: piece.id });
    if (piece.state !== 'done') return;
    if (pieces.every((p) => p.state === 'done')) {
      locked.current = Date.now() + WHOLE_LOCK_MS;
      later.current = setTimeout(() => haptics.whole(), WHOLE_BUZZ_MS);
      return;
    }
    later.current = setTimeout(() => {
      const then = upNext(latest.current, piece.id);
      if (!touched.current && then) {
        setFrom(1);
        setPicked(then.id);
      }
    }, MOVE_ON_MS);
  }, [pieces]);
  useEffect(() => () => clearTimeout(later.current), []);

  const title = chosen ? chosen.name : whole.title;
  return (
    <View testID="day-slide">
      <View style={styles.top}>
        <Text variant="label" weight={400} color="inkMuted" tabular style={styles.next}>
          {next}
        </Text>
        {count.words ? <Count {...count} /> : null}
      </View>
      <View style={[styles.lens, { minHeight: LENS * Math.max(1, fontScale) }]}>
        <Turn on={title} from={from} style={styles.words}>
          <Text variant={title.length > LONG_NAME ? 'title2' : 'title1'} numberOfLines={2} accessibilityLiveRegion={chosen ? 'none' : 'polite'}>
            {title}
          </Text>
          <Text variant="label" weight={400} color="inkMuted" tabular numberOfLines={2}>
            {chosen ? chosen.words : whole.words}
          </Text>
        </Turn>
        {chosen ? <Do piece={chosen} onPress={() => press(chosen.id)} /> : null}
      </View>
      <View style={styles.bar} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && pieces.length > 0 ? (
          <Bar
            pieces={pieces}
            width={width}
            chosen={chosen?.id ?? null}
            kick={kick}
            left={[count.number, count.words].filter((w) => w !== null && w !== '').join(' ')}
            title={title}
            onChoose={(id) => {
              clearTimeout(later.current);
              haptics.pass();
              move(id);
            }}
            onHold={(on) => {
              touched.current = on;
              if (on) clearTimeout(later.current);
            }}
            onPress={press}
            onOpen={open}
          />
        ) : null}
      </View>
    </View>
  );
}

interface BarProps {
  pieces: readonly SlidePiece[];
  width: number;
  chosen: string | null;
  kick: { id: string } | null;
  /** "7 left", said after the piece. */
  left: string;
  title: string;
  onChoose: (id: string) => void;
  onHold: (on: boolean) => void;
  onPress: (id: string | undefined) => void;
  onOpen: (id: string | undefined) => void;
}

function Bar({ pieces, width, chosen, kick, left, title, onChoose, onHold, onPress, onOpen }: BarProps) {
  const theme = useTheme();
  const styles = useStyles();
  const calm = theme.reduceMotion;
  const at = pieces.findIndex((p) => p.id === chosen);
  const key = pieces.map((p) => `${p.id}:${p.state}:${p.amount}:${p.prayer ? 1 : 0}`).join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is all the plan reads of the pieces
  const plan = useMemo(() => planOf(pieces, width, calm), [key, width, calm]);
  const [first] = useState(() => ({ plan, sim: newSim(plan, at) }));
  const planV = useSharedValue<SlidePlan>(first.plan);
  const sim = useSharedValue<SlideSim>(first.sim);
  /** Goes up with every frame drawn: the pieces' styles follow it. */
  const frame = useSharedValue(0);

  const run = useCallback(() => {
    'worklet';
    const now = sim.value;
    if (now.running) return;
    now.running = true;
    let last = 0;
    const tick = (t: number) => {
      const s = sim.value;
      if (s.gone) return;
      const busy = stepSim(s, planV.value, last ? (t - last) / 1000 : 0.016);
      last = t;
      s.running = busy;
      frame.value += 1;
      if (busy) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [sim, planV, frame]);

  const kicked = useRef(kick);
  useEffect(() => {
    const kickAt = kick && kicked.current !== kick ? plan.ids.indexOf(kick.id) : -1;
    kicked.current = kick;
    runOnUI((next: SlidePlan, sel: number, leap: number) => {
      'worklet';
      const was = planV.value;
      const s = sim.value;
      if (was.ids.join() !== next.ids.join()) {
        const made = newSim(next, sel, { sim: s, ids: was.ids });
        made.clock = s.clock;
        made.running = s.running;
        sim.value = made;
      }
      planV.value = next;
      if (!sim.value.live) sim.value.sel = sel;
      if (leap >= 0) kickSim(sim.value, next, leap);
      run();
    })(plan, at, kickAt);
  }, [plan, at, kick, planV, sim, run]);
  useEffect(
    () => () => {
      runOnUI(() => {
        'worklet';
        sim.value.gone = true;
      })();
    },
    [sim]
  );

  const doIt = useRef({ onChoose, onHold, onPress, onOpen, ids: plan.ids });
  doIt.current = { onChoose, onHold, onPress, onOpen, ids: plan.ids };
  const chose = useCallback((k: number) => doIt.current.ids[k] !== undefined && doIt.current.onChoose(doIt.current.ids[k]!), []);
  const pressed = useCallback((k: number) => doIt.current.onPress(doIt.current.ids[k]), []);
  const opened = useCallback((k: number) => doIt.current.onOpen(doIt.current.ids[k]), []);
  const held = useCallback((on: boolean) => doIt.current.onHold(on), []);
  const gesture = useMemo(() => {
    const slide = Gesture.Pan()
      .withTestId('day-slide-pan')
      .enabled(!plan.whole)
      // Up or down first is the page's: it scrolls, and nothing here is done by it
      .activeOffsetX([-SLIDE_FROM, SLIDE_FROM])
      .failOffsetY([-SCROLL_FROM, SCROLL_FROM])
      .maxPointers(1)
      .shouldCancelWhenOutside(false)
      .onStart((e) => {
        holdSim(sim.value, e.absoluteY);
        runOnJS(held)(true);
        const m = moveSim(sim.value, planV.value, e.x, e.absoluteY);
        if (m.chose >= 0) runOnJS(chose)(m.chose);
        run();
      })
      .onUpdate((e) => {
        const m = moveSim(sim.value, planV.value, e.x, e.absoluteY);
        if (m.chose >= 0) runOnJS(chose)(m.chose);
        if (m.pressed >= 0) runOnJS(pressed)(m.pressed);
        run();
      })
      .onFinalize(() => {
        if (!sim.value.live) return;
        letGo(sim.value);
        runOnJS(held)(false);
        run();
      });
    const tap = Gesture.Tap()
      .withTestId('day-slide-tap')
      .enabled(!plan.whole)
      .maxDuration(TAP_MS)
      // Moved further than this it is a slide, or the page's scroll, and opens nothing
      .maxDistance(SLIDE_FROM)
      .onBegin((e) => {
        sim.value.press = e.pointerType === BY_KEY ? -1 : tapAt(sim.value, planV.value, e.x, e.y);
        run();
      })
      .onEnd((_, ok) => {
        const k = sim.value.press;
        if (!ok || k < 0) return;
        if (k !== sim.value.sel) {
          sim.value.sel = k;
          runOnJS(chose)(k);
        }
        runOnJS(opened)(k);
      })
      .onFinalize(() => {
        sim.value.press = -1;
        run();
      });
    return Gesture.Race(slide, tap);
  }, [plan.whole, sim, planV, run, chose, pressed, opened, held]);

  const piece = pieces[at];
  const said = [[title, piece?.words].filter(Boolean).join(', '), left].filter(Boolean).join('. ');
  const go = (to: number) => pieces[to] && onChoose(pieces[to].id);
  const onAction = (e: AccessibilityActionEvent) => {
    const { actionName } = e.nativeEvent;
    if (actionName === 'increment') go(at + 1);
    else if (actionName === 'decrement') go(at - 1);
    else if (actionName === 'activate') onOpen(piece?.id);
    else if (actionName === 'do') onPress(piece?.id);
  };
  const colors = pieceColors(theme);

  return (
    <GestureDetector gesture={gesture} touchAction="pan-y" userSelect="none">
      <View
        ref={keepEdgeSwipes}
        collapsable={false}
        style={styles.pieces}
        testID="day-slide-bar"
        {...(plan.whole
          ? null
          : {
              accessible: true,
              accessibilityRole: 'adjustable' as const,
              accessibilityLabel: 'Your day',
              accessibilityValue: { text: said },
              accessibilityHint: 'Moves through your day, one thing at a time',
              accessibilityActions: [{ name: 'increment' }, { name: 'decrement' }, ...(piece?.options ? [{ name: 'activate', label: piece.options }] : []), ...(piece?.action ? [{ name: 'do', label: piece.action }] : [])],
              onAccessibilityAction: onAction,
              onAccessibilityTap: () => onOpen(piece?.id),
              ...ariaSlider({ at: at + 1, of: pieces.length, text: said, onMove: (to) => go(to - 1), onPress: () => onOpen(piece?.id) }),
            })}
      >
        <View style={styles.fillAll} pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {pieces.map((p, k) => (
            <Piece key={p.id} k={k} state={p.state} sim={sim} frame={frame} {...colors} />
          ))}
          {pieces.map((p, k) => (p.prayer ? <Name key={p.id} k={k} name={p.short ?? p.name} on={p.id === chosen} sim={sim} frame={frame} run={run} /> : null))}
          <Dot sim={sim} frame={frame} />
          <One sim={sim} frame={frame} />
        </View>
      </View>
    </GestureDetector>
  );
}

interface Moving {
  sim: SharedValue<SlideSim>;
  frame: SharedValue<number>;
}

/** What is drawn now; reading `frame` has a style follow every frame. */
function seen(sim: SharedValue<SlideSim>, frame: SharedValue<number>): SlideSim {
  'worklet';
  void frame.value;
  return sim.value;
}

interface PieceColors {
  off: string;
  /** The chosen one, while it isn't done. */
  offOn: string;
  soft: string;
  /** Round the prayer whose time it is. */
  edge: string;
  clear: string;
}

function pieceColors(theme: Theme): PieceColors {
  const { off, on } = openPiece(theme);
  return { off, offOn: on, soft: theme.colors.accentSoft, edge: theme.colors.accent, clear: withAlpha(theme.colors.lineStrong, 0) };
}

const Piece = memo(function Piece({ k, state, sim, frame, off, offOn, soft, edge, clear }: { k: number; state: PieceState } & Moving & PieceColors) {
  const styles = useStyles();
  const place = useAnimatedStyle(() => {
    const s = seen(sim, frame);
    if (s.ww[k] === undefined) return { opacity: 0 };
    const tone = interpolateColor(Math.max(0, Math.min(1, s.sit[k]!)), [0, 1], [off, offOn]);
    return {
      opacity: 1,
      width: s.ww[k]!,
      height: s.hh[k]!,
      borderTopLeftRadius: s.left[k]!,
      borderBottomLeftRadius: s.left[k]!,
      borderTopRightRadius: s.right[k]!,
      borderBottomRightRadius: s.right[k]!,
      backgroundColor: state === 'later' ? clear : state === 'open' || state === 'missed' ? tone : soft,
      transform: [{ translateX: s.x[k]! }, { translateY: s.y[k]! }],
    };
  });
  const fill = useAnimatedStyle(() => {
    const s = seen(sim, frame);
    const f = Math.max(0, Math.min(1, s.fill[k] ?? 0));
    return { opacity: f > 0 ? 1 : 0, transform: [{ translateY: (1 - f) * (s.hh[k] ?? 0) }] };
  });
  return (
    <Animated.View style={[styles.piece, place]} testID={`day-piece-${state}`}>
      <Animated.View style={[styles.fill, fill]} />
      {state === 'due' || state === 'later' ? <Edge k={k} due={state === 'due'} sim={sim} frame={frame} off={off} offOn={offOn} edge={edge} /> : null}
    </Animated.View>
  );
});

/**
 * The line round a prayer whose time it is, or hasn't come. A view of its own:
 * on Android a view that clips and then loses its border draws nothing inside
 * it any more, and the prayer would stay empty once it's logged.
 */
function Edge({ k, due, sim, frame, off, offOn, edge }: { k: number; due: boolean } & Moving & Pick<PieceColors, 'off' | 'offOn' | 'edge'>) {
  const styles = useStyles();
  const line = useAnimatedStyle(() => {
    const s = seen(sim, frame);
    return {
      borderColor: due ? edge : interpolateColor(Math.max(0, Math.min(1, s.sit[k] ?? 0)), [0, 1], [off, offOn]),
      borderTopLeftRadius: s.left[k] ?? 0,
      borderBottomLeftRadius: s.left[k] ?? 0,
      borderTopRightRadius: s.right[k] ?? 0,
      borderBottomRightRadius: s.right[k] ?? 0,
    };
  });
  return <Animated.View style={[styles.edge, due ? styles.due : styles.hollow, line]} />;
}

const Name = memo(function Name({ k, name, on, sim, frame, run }: { k: number; name: string; on: boolean; run: () => void } & Moving) {
  const styles = useStyles();
  const place = useAnimatedStyle(() => {
    const s = seen(sim, frame);
    return { opacity: s.nameOn[k] ?? 0, transform: [{ translateX: s.nameX[k] ?? 0 }] };
  });
  const measured = (w: number) =>
    runOnUI((wide: number) => {
      'worklet';
      if (sim.value.nameW[k] === undefined || Math.abs(sim.value.nameW[k]! - wide) < 0.5) return;
      // Seen for the first time: there at once
      if (!sim.value.nameW[k]) sim.value.nameOn[k] = 1;
      sim.value.nameW[k] = wide;
      run();
    })(w);
  return (
    <Animated.View style={[styles.name, place]} onLayout={(e) => measured(e.nativeEvent.layout.width)}>
      <Text variant="caption" weight={on ? 600 : 500} color={on ? 'accentInk' : 'inkMuted'} numberOfLines={1} maxFontSizeMultiplier={NAMES_GROW}>
        {name}
      </Text>
    </Animated.View>
  );
});

/** Under a chosen thing, which has no name there. */
function Dot({ sim, frame }: Moving) {
  const styles = useStyles();
  const place = useAnimatedStyle(() => {
    const s = seen(sim, frame);
    return { opacity: s.dotOn, transform: [{ translateX: s.dotX }, { translateY: s.dotY }] };
  });
  return <Animated.View style={[styles.dot, place]} />;
}

/** Lies over the pieces once they have closed up, so that no line shows between them. */
function One({ sim, frame }: Moving) {
  const styles = useStyles();
  const over = useAnimatedStyle(() => {
    const s = seen(sim, frame);
    return { opacity: Math.max(0, (s.fuse - 0.94) / 0.06), transform: [{ translateY: MIDDLE - WHOLE_HEIGHT / 2 }] };
  });
  return <Animated.View style={[styles.one, over]} />;
}

/** The round button: does the chosen thing, takes back a done one, and is a clock while its time hasn't come. */
function Do({ piece, onPress }: { piece: SlidePiece; onPress: () => void }) {
  const theme = useTheme();
  const styles = useStyles();
  const c = theme.colors;
  const { state, action } = piece;
  const pop = useSharedValue(1);
  const was = useRef({ id: piece.id, state });
  useEffect(() => {
    const same = was.current.id === piece.id && was.current.state !== state;
    was.current = { id: piece.id, state };
    if (!same || theme.reduceMotion) return;
    pop.value = 0.82;
    pop.value = withTiming(1, { duration: 360, easing: SETTLE });
  }, [piece.id, state, pop, theme.reduceMotion]);
  const popped = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const waits = !action;
  const ready = state === 'open' || state === 'due';
  const path = waits ? iconPaths.clock : state === 'done' ? UNDO_PATH : state === 'missed' ? iconPaths.edit : iconPaths.check;
  return (
    <Animated.View style={popped}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={action ?? `${piece.name}. ${piece.words}`}
        accessibilityState={{ disabled: waits }}
        aria-disabled={waits}
        disabled={waits}
        onPress={onPress}
        testID="day-slide-do"
        style={styles.do}
      >
        {({ pressed }) => (
          <View style={[styles.disc, ready ? styles.doReady : waits ? styles.doWaits : styles.doOther, pressed && ready && styles.doPressed, pressed && !theme.reduceMotion && styles.doGives]}>
            <Svg width={BUTTON_ICON} height={BUTTON_ICON} viewBox="0 0 24 24" fill="none" {...decorativeSvgProps}>
              <Path d={path} stroke={ready ? c.onAccent : waits ? c.inkMuted : c.accentInk} strokeWidth={ready || state === 'done' ? 2.4 : 1.8} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

/** Its words come in from the side they stand on when `on` changes. */
function Turn({ on, from, style, children }: { on: string; from: number; style: object; children: React.ReactNode }) {
  const theme = useTheme();
  const t = useSharedValue(1);
  const was = useRef(on);
  useEffect(() => {
    if (was.current === on) return;
    was.current = on;
    if (theme.reduceMotion) return;
    t.value = 0;
    t.value = withTiming(1, { duration: theme.duration.fast, easing: theme.easing.standard });
  }, [on, t, theme]);
  const move = useAnimatedStyle(() => ({ opacity: 0.35 + 0.65 * t.value, transform: [{ translateX: (1 - t.value) * 10 * from }] }));
  return <Animated.View style={[style, move]}>{children}</Animated.View>;
}

/** "7 left": the number rolls down as things are done, and up when one is taken back. */
function Count({ number, words }: { number: number | null; words: string }) {
  const theme = useTheme();
  const styles = useStyles();
  const t = useSharedValue(1);
  const way = useSharedValue(1);
  const was = useRef(number);
  useEffect(() => {
    const before = was.current;
    was.current = number;
    if (before === number || before === null || number === null || theme.reduceMotion) return;
    way.value = number < before ? 1 : -1;
    t.value = 0;
    t.value = withTiming(1, { duration: 380, easing: SETTLE });
  }, [number, t, way, theme.reduceMotion]);
  const roll = useAnimatedStyle(() => ({ opacity: Math.min(1, t.value * 1.5), transform: [{ translateY: (1 - t.value) * 16 * way.value }] }));
  return (
    <View style={styles.count} accessible accessibilityLabel={number === null ? words : `${number} ${words}`}>
      {number === null ? null : (
        <Animated.View style={roll}>
          <Text variant="label" weight={600} color="accentInk" tabular>
            {number}
          </Text>
        </Animated.View>
      )}
      <Text variant="label" weight={600} color="accentInk">
        {words}
      </Text>
    </View>
  );
}

/** Two lines of the smaller title and one under it: kept whatever is named, so the page never moves under a sliding finger. */
const LENS = 84;

const useStyles = makeStyles((t) => {
  const corner = { position: 'absolute', top: 0, left: 0 } as const;
  return {
    top: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: t.space[3], minHeight: t.space[5] },
    next: { flexShrink: 1 },
    count: { flexDirection: 'row', gap: t.space[1], overflow: 'hidden' },
    lens: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
    words: { flex: 1, minWidth: 0 },
    // The day runs from left to right in every layout
    bar: { height: BAR_HEIGHT, marginTop: t.space[2], direction: 'ltr' },
    pieces: { height: BAR_HEIGHT, cursor: 'pointer' },
    fillAll: { ...corner, right: 0, bottom: 0 },
    piece: { ...corner, overflow: 'hidden' },
    edge: { ...corner, right: 0, bottom: 0 },
    hollow: { borderWidth: 1.5 },
    due: { borderWidth: 2 },
    fill: { ...corner, right: 0, height: FILL_HEIGHT, backgroundColor: t.colors.accent },
    name: { ...corner, top: NAMES_TOP },
    dot: { ...corner, width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: t.colors.ink },
    one: { ...corner, right: 0, height: WHOLE_HEIGHT, borderRadius: WHOLE_ROUND, backgroundColor: t.colors.accent },
    // Its disc ends where the bar does
    do: { width: BUTTON, height: BUTTON, marginRight: (BUTTON_SEEN - BUTTON) / 2, borderRadius: BUTTON / 2, alignItems: 'center', justifyContent: 'center' },
    disc: { width: BUTTON_SEEN, height: BUTTON_SEEN, borderRadius: BUTTON_SEEN / 2, alignItems: 'center', justifyContent: 'center' },
    doReady: { backgroundColor: t.colors.accent },
    doPressed: { backgroundColor: t.colors.accentPressed },
    doOther: { backgroundColor: t.colors.accentSoft },
    doWaits: { borderWidth: 1.5, borderColor: t.colors.line },
    doGives: { transform: [{ scale: 0.92 }] },
  };
});
