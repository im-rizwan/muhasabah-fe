import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, useWindowDimensions, View, type AccessibilityActionEvent, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector, PointerType, type GestureStateManager, type GestureTouchEvent } from 'react-native-gesture-handler';
import Animated, { Easing, interpolateColor, runOnJS, runOnUI, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { ariaSlider } from '@/components/web/aria';
import { ownTouches } from '@/components/web/own-touches';
import { makeStyles, useTheme, type Theme } from '@/theme';
import { decorativeSvgProps } from '@/utils/a11y';
import { withAlpha } from '@/utils/color';
import { haptics } from '@/utils/haptics';
import { pageRan } from '@/utils/page-moves';
import { keepEdgeSwipes } from '@/utils/system-bars';
import { DayCells, type DayCell } from './DayCells';
import { handDown, handLost, handMove, handTick, handUp, heard, SIGN, signAt, type HandDay, type HandWord } from './day-hand';
import {
  besideOf,
  agreeSim, BAR_HEIGHT, DOT, keepSim, kickSim, MIDDLE, NAMES_TOP, newSim, pieceAt, planOf, putSim, stepSim, tapAt, upNext, WHOLE_HEIGHT, WHOLE_ROUND,
  type PieceState, type SlidePiece, type SlidePlan, type SlideSim,
} from './day-slide';
import { dayUnder, pinchEnd, pinchLands, pinchMove, pinchStart, zoomTo, zoomTurned, type ZoomLevel, type ZoomPlan } from './day-zoom';
import { Icon } from './Icon';
import { iconPaths } from './icons.generated';
import { openPiece } from './pieces';
import { Text } from './Text';

/** The weeks it can step back to. */
export interface DaySlideDays {
  /** Five weeks; the last day of them is today. */
  cells: readonly DayCell[];
  /** Which of them the bar shows. */
  shown: number;
  /** 0 the day, 1 the seven it is among, 2 all of them. */
  level: ZoomLevel;
  onLevel: (level: ZoomLevel) => void;
  /** Into a day. */
  onDay: (day: string) => void;
}

/** A day beside the one in the bar. */
export interface DayBeside {
  day: string;
  /** "Yesterday". */
  name: string;
  /** Its things, to be seen as it comes in; null while they aren't known. */
  pieces: readonly SlidePiece[] | null;
}

export interface DaySlideProps<P extends SlidePiece> {
  /** Which day it is. */
  day?: string;
  /** Another day than today has its name over the bar, and a way back. */
  dayName?: string | null;
  onToday?: () => void;
  /** Its things aren't known yet: it stays closed until they are. */
  waits?: boolean;
  days?: DaySlideDays | null;
  /** Slid on past its first piece, or its last: into the day beside it. */
  onRoll?: (way: -1 | 1) => void;
  /** The days beside this one, where there are any: slid to the end on their side, or tapped there, the bar goes to them. */
  before?: DayBeside | null;
  after?: DayBeside | null;
  /** Beside the count: what else can be done with the bar. */
  more?: ReactNode;
  /** The day's things, in the order the day goes. */
  pieces: readonly P[];
  /** The same as pressing its circle in the list. */
  onPress: (piece: P) => void;
  /** A tap on the piece itself: the same as pressing its words in the list, which opens what there is to choose. */
  onOpen: (piece: P) => void;
  /** Pulled up or down to one of its stops: "3 of 5 pages". Not for one that is only done or not: that is `onPress`. */
  onFill: (piece: P, stop: number) => void;
  /** Swept over with a held finger: all of them are done, and one Undo takes them all back. The prayers among them are only picked up: how each was prayed is still to be asked, and nothing here logs one. */
  onSeveral: (pieces: P[]) => void;
  /** Taken out of the row and put down behind another one, or before them all. For this day only. */
  onMove: (piece: P, after: string | null) => void;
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
export function DaySlide<P extends SlidePiece>({ pieces, day = '', dayName = null, onToday, waits = false, days = null, onRoll, before = null, after = null, more, onPress, onOpen, onFill, onSeveral, onMove, next, count, whole }: DaySlideProps<P>) {
  const styles = useStyles();
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const level = days?.level ?? 0;
  /** The day a finger is on while days are shown. */
  const [on, setOn] = useState<number | null>(null);
  const cell = days && level ? (days.cells[on ?? days.shown] ?? null) : null;
  const done = pieces.length > 0 && pieces.every((p) => p.state === 'done');
  const chosen = done ? null : (pieces.find((p) => p.id === picked) ?? upNext(pieces));
  /** Which way the words come in from. */
  const [from, setFrom] = useState(1);
  const locked = useRef(0);
  /** What a finger is doing with the bar right now, before it lifts. */
  const [doing, setDoing] = useState<Doing | null>(null);
  /** The weeks are where the words are. */
  const [high, setHigh] = useState(false);
  /** Done together by one sweep: they are one thing that happened. */
  const swept = useRef<readonly string[]>([]);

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

  const into = (k: number) => {
    const to = days?.cells[k];
    if (!to || to.kind !== 'past') return;
    setOn(null);
    if (k !== days.shown) days.onDay(to.day);
    days.onLevel(0);
  };

  const hear = (words: readonly Heard[]) => {
    for (const { word, id, n, all, t0 } of words) {
      const piece = pieces.find((p) => p.id === id);
      const last = piece ? piece.stops.length - 1 : 0;
      if (word === 'day') {
        haptics.pass();
        setOn(n);
        continue;
      }
      if (word === 'high') {
        setHigh(n > 0);
        continue;
      }
      if (word === 'near') {
        haptics.pass(true);
        continue;
      }
      if (word === 'level') {
        setOn(null);
        days?.onLevel(n as ZoomLevel);
        continue;
      }
      if (word === 'into') {
        haptics.pass(true);
        into(n);
        continue;
      }
      if (word === 'roll' || word === 'sign') {
        // A tap that only stops the page isn't one on the sign
        if (t0 && pageRan(t0)) continue;
        haptics.pass(true);
        setDoing(null);
        onRoll?.(n < 0 ? -1 : 1);
        continue;
      }
      if (word === 'beside') {
        const far = Math.abs(n);
        const was = doing?.what === 'beside' ? doing.n : 0;
        // Felt where letting go begins to mean the other day, and where it stops meaning it
        if (far === 3 || was === 3) haptics.pass(far === 3);
        setDoing(far > 1 ? { what: 'beside', id: n < 0 ? 'before' : 'after', n: far } : null);
        continue;
      }
      if (word === 'claim' || word === 'rest') {
        // Nothing moves on by itself while a finger is on it
        touched.current = word === 'claim';
        clearTimeout(later.current);
        if (word === 'rest') setDoing(null);
      } else if (word === 'paint' && n) {
        haptics.pass();
        setDoing({ what: 'paint', id, n, all });
      } else if (word === 'paint') {
        setDoing({ what: 'paint', id, n });
      } else if (word === 'several') {
        const ones = pieces.filter((p) => all?.includes(p.id));
        swept.current = ones.map((p) => p.id);
        haptics.mark();
        onSeveral(ones);
      } else if (!piece) {
        continue;
      } else if (word === 'choose') {
        if (piece.id === chosen?.id) continue;
        haptics.pass(piece.prayer);
        move(piece.id);
      } else if (word === 'held') {
        haptics.held();
        move(piece.id);
        setDoing({ what: 'held', id, n: piece.at });
      } else if (word === 'step') {
        haptics.pass(n === last);
        setDoing({ what: 'fill', id, n });
      } else if (word === 'place') {
        haptics.pass();
        setDoing({ what: 'carry', id, n });
      } else if (word === 'move') {
        haptics.mark();
        onMove(piece, pieces.filter((p) => p !== piece)[n - 1]?.id ?? null);
      } else if (word === 'open') {
        if (pageRan(n)) continue;
        if (piece.id !== chosen?.id) {
          haptics.pass(piece.prayer);
          move(piece.id);
        }
        open(piece.id);
      } else if (word === 'fill') {
        if (last > 1) onFill(piece, n);
        else press(piece.id);
      }
    }
  };

  // A prayer's time comes in while they're here: it is what matters now
  const due = pieces.find((p) => p.state === 'due')?.id;
  const wasDue = useRef(due);
  useEffect(() => {
    if (due && wasDue.current !== due) setPicked(due);
    wasDue.current = due;
  }, [due]);

  // Done or taken back, here or in the lists: it is shown a moment, then what's next takes its place
  const stood = useRef<Map<string, boolean> | null>(null);
  const latest = useRef(pieces);
  latest.current = pieces;
  const touched = useRef(false);
  const later = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [kick, setKick] = useState<{ id: string } | null>(null);
  const wasDay = useRef(day);
  useEffect(() => {
    const was = wasDay.current === day ? stood.current : null;
    wasDay.current = day;
    stood.current = new Map(pieces.map((p) => [p.id, p.state === 'done']));
    if (!was) return;
    const changed = pieces.filter((p) => (was.get(p.id) ?? false) !== (p.state === 'done'));
    // Several at once were done elsewhere, or have only just been read
    const together = changed.length > 1 && changed.every((p) => swept.current.includes(p.id));
    // Prayers of a sweep change after the rest of it, once they're answered
    if (together) swept.current = swept.current.filter((id) => !changed.some((p) => p.id === id));
    if ((changed.length !== 1 && !together) || pieces.filter((p) => !was.has(p.id)).length > 1) return;
    // Of several the wave runs out from their middle
    const piece = changed[Math.floor(changed.length / 2)]!;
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
  }, [pieces, day]);
  useEffect(() => () => clearTimeout(later.current), []);

  const said = cell ? { title: cell.name, words: cell.words } : ((doing && sayDoing(doing, pieces, { before, after })) ?? (chosen ? { title: chosen.name, words: chosen.words } : pieces.length ? whole : { title: dayName ?? '', words: waits ? '' : 'Nothing was asked on this day' }));
  const { title } = said;
  /** Pulled through its amounts, the number stands over the thumb, and the words make room for it. */
  const amount = doing?.what === 'fill' ? (pieces.find((p) => p.id === doing.id && p.stops.length > 2)?.stops[doing.n]?.words ?? null) : null;
  return (
    <View style={styles.all} testID="day-slide">
      <View style={styles.top}>
        <Text variant="label" weight={400} color="inkMuted" tabular style={styles.next}>
          {cell ? (level === 2 ? `${cell.short} · ${cell.words}` : 'Seven days') : (dayName ?? next)}
        </Text>
        <View style={styles.side}>
          {cell || dayName ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Back to today" hitSlop={14} onPress={() => { setOn(null); onToday?.(); }} testID="day-slide-today">
              <Text variant="label" weight={600} color="accentInk" style={styles.link}>
                Today
              </Text>
            </Pressable>
          ) : count.words ? (
            <Count {...count} />
          ) : null}
          {more}
        </View>
      </View>
      <Dim on={amount !== null} gone={level === 2 || high} style={[styles.lens, { minHeight: LENS * Math.max(1, fontScale) }]}>
        <Turn on={title} from={from} style={styles.words}>
          <Text variant={title.length > LONG_NAME ? 'title2' : 'title1'} numberOfLines={2} accessibilityLiveRegion={chosen ? 'none' : 'polite'}>
            {title}
          </Text>
          <Text variant="label" weight={400} color="inkMuted" tabular numberOfLines={2}>
            {said.words}
          </Text>
        </Turn>
        {cell ? <Into name={cell.name} onPress={() => into(on ?? days!.shown)} /> : chosen ? <Do piece={chosen} onPress={() => press(chosen.id)} /> : null}
      </Dim>
      <View style={styles.bar} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && (pieces.length > 0 || days) ? (
          <Bar
            day={day}
            waits={waits}
            days={days}
            on={on}
            onDayAt={setOn}
            onInto={into}
            before={onRoll ? before : null}
            after={onRoll ? after : null}
            pieces={pieces}
            width={width}
            chosen={chosen?.id ?? null}
            kick={kick}
            left={[count.number, count.words].filter((w) => w !== null && w !== '').join(' ')}
            title={chosen?.name ?? whole.title}
            amount={amount}
            onChoose={(id) => {
              clearTimeout(later.current);
              haptics.pass(pieces.find((p) => p.id === id)?.prayer);
              move(id);
            }}
            onPress={press}
            onOpen={open}
            onHear={hear}
          />
        ) : null}
      </View>
    </View>
  );
}

/** What a finger is doing: held, pulled to a stop, or sweeping over so many. */
interface Doing {
  what: 'held' | 'fill' | 'paint' | 'carry' | 'beside';
  id: string;
  n: number;
  /** paint: which ones. */
  all?: readonly string[];
}

/** What the hand's reader says, with the piece by its id: its place can change while a word is on its way. */
interface Heard {
  /** Of the hand's own words, and of the days: one is named, the camera is nearer another step or goes to it, or into a day. */
  word: HandWord | 'day' | 'near' | 'high' | 'level' | 'into';
  id: string;
  n: number;
  all?: string[];
  /** sign: when the finger came down. */
  t0?: number;
}

const UP_OR_ALONG = (p: SlidePiece): string => {
  const ways = [p.stops.length > 2 ? 'Up to fill' : 'Up when it’s done', p.paints ? 'along for several' : null, p.moves ? 'down to move it' : null];
  return ways.filter(Boolean).join(', ');
};

/** Where a carried one would stand: after which prayer, and only today. */
function placeWords(p: SlidePiece, n: number, pieces: readonly SlidePiece[]): string {
  const others = pieces.filter((x) => x !== p);
  const before = others.slice(0, n).reverse().find((x) => x.prayer);
  if (n === pieces.indexOf(p)) return 'Where it was';
  return before ? `After ${before.short ?? before.name}, today only` : 'First, today only';
}

/** The words over the bar while a finger does something: what lifting it now would do. */
function sayDoing({ what, id, n, all }: Doing, pieces: readonly SlidePiece[], beside: Partial<Record<string, DayBeside | null>>): { title: string; words: string } | null {
  if (what === 'beside') return beside[id] ? { title: beside[id].name, words: n === 3 ? 'Let go to go there' : 'A little further' } : null;
  if (what === 'paint' && n) {
    const prayers = pieces.filter((x) => x.prayer && all?.includes(x.id));
    const about = prayers.length === 1 ? prayers[0]!.name : prayers.length === n ? 'them' : 'the prayers';
    return { title: `${n} at once`, words: prayers.length ? `Let go, then say how you prayed ${about}` : 'Let go, and they’re done' };
  }
  if (what === 'paint') return { title: 'None', words: 'Sweep over what you’ve done' };
  const p = pieces.find((x) => x.id === id);
  if (!p) return null;
  if (what === 'carry') return { title: p.name, words: placeWords(p, n, pieces) };
  const last = p.stops.length - 1;
  if (last < 1) return { title: p.name, words: what === 'held' && p.moves ? 'Down to move it' : p.words };
  if (what === 'held') return { title: p.name, words: p.at === last ? 'Down to take it back' : p.prayer ? `Up to log it as prayed${p.paints ? ', along for several' : ''}` : UP_OR_ALONG(p) };
  if (last > 1) return { title: p.name, words: p.stops[n]?.words ?? p.words };
  return { title: p.name, words: n === p.at ? p.words : n ? (p.prayer ? 'Let go, and it’s logged as prayed' : 'Let go, and it’s done') : 'Let go, and it’s taken back' };
}

interface BarProps {
  day: string;
  waits: boolean;
  days: DaySlideDays | null;
  on: number | null;
  onDayAt: (k: number) => void;
  onInto: (k: number) => void;
  before: DayBeside | null;
  after: DayBeside | null;
  pieces: readonly SlidePiece[];
  width: number;
  chosen: string | null;
  kick: { id: string } | null;
  /** "7 left", said after the piece. */
  left: string;
  title: string;
  /** "3 of 5 pages", over the thumb that fills it. */
  amount: string | null;
  onChoose: (id: string) => void;
  onPress: (id: string | undefined) => void;
  onOpen: (id: string | undefined) => void;
  onHear: (words: readonly Heard[]) => void;
}

/** As long as a day takes to leave. */
const LEAVES_MS = 700;
/** What a hand can do while days are shown: go along them, and into one. */
const quietHand = (width: number, before = false, after = false): HandDay => ({ width, steps: [], at: [], paints: [], moves: [], from: 0, before, after, lead: before ? SIGN : 0, trail: after ? SIGN : 0, quiet: true });
/** The page's own margin: what comes in from the side is seen up to the edge of the glass, and no further. */
const MARGIN = 20;
/** So far over the bar the weeks begin, and a finger on them is heard. */
const OVER = 82;

/** All that a plan reads of the pieces. */
const keyOf = (pieces: readonly SlidePiece[]): string => pieces.map((p) => `${p.id}:${p.state}:${p.amount}:${p.at}/${p.stops.length}:${p.prayer ? 1 : 0}${p.paints ? 1 : 0}${p.moves ? 1 : 0}`).join('|');

function Bar({ day, waits, days, on, onDayAt, onInto, before: dayBefore, after: dayAfter, pieces, width, chosen, kick, left, title, amount, onChoose, onPress, onOpen, onHear }: BarProps) {
  const theme = useTheme();
  const styles = useStyles();
  const calm = theme.reduceMotion;
  const before = !!dayBefore;
  const after = !!dayAfter;
  const at = pieces.findIndex((p) => p.id === chosen);
  const key = keyOf(pieces);
  const kinds = days?.cells.map((c) => c.kind).join() ?? '';
  const shown = days?.shown ?? 0;
  const level = days?.level ?? 0;
  const zoomPlan = useMemo<ZoomPlan | null>(() => (kinds ? { width, kinds: kinds.split(',') as ZoomPlan['kinds'], shown, calm } : null), [kinds, width, shown, calm]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is all the plan reads of the pieces
  const plan = useMemo(() => planOf(pieces, width, calm, { before, after, day, days: zoomPlan }), [key, width, calm, before, after, day, zoomPlan]);
  const [first] = useState(() => ({ plan, sim: newSim(plan, at) }));
  /** The day that was there is still drawn while it leaves. */
  const [stands, setStands] = useState({ day, key, pieces, left: null as { day: string; pieces: readonly SlidePiece[] } | null });
  if (stands.day !== day) setStands({ day, key, pieces, left: { day: stands.day, pieces: stands.pieces } });
  else if (stands.key !== key) setStands({ ...stands, key, pieces });
  const { left: leaving } = stands;
  useEffect(() => {
    if (!leaving) return undefined;
    const gone = setTimeout(() => setStands((s) => ({ ...s, left: null })), LEAVES_MS);
    return () => clearTimeout(gone);
  }, [leaving]);
  /** Which day beside a finger is about: it is drawn from before it is seen until a while after. */
  const [toward, setToward] = useState<-1 | 0 | 1>(0);
  const beside = toward < 0 ? dayBefore : toward > 0 ? dayAfter : null;
  const besidePieces = beside?.pieces ?? null;
  const besideKey = beside && besidePieces ? `${beside.day} ${keyOf(besidePieces)}` : '';
  const planV = useSharedValue<SlidePlan>(first.plan);
  const grid = useMemo(() => quietHand(width), [width]);
  /** A day that is done is one piece: a hand can only go on from it to another. */
  const hand_ = useMemo<HandDay>(() => (plan.whole || !plan.ids.length ? quietHand(width, before, after) : plan), [plan, width, before, after]);
  const handV = useSharedValue<HandDay>(hand_);
  useEffect(() => {
    handV.value = hand_;
  }, [hand_, handV]);
  const tall = useSharedValue(0);
  const sim = useSharedValue<SlideSim>(first.sim);
  /** Goes up with every frame drawn: the pieces' styles follow it. */
  const frame = useSharedValue(0);

  // The day that a finger is about is drawn where it lies, out of sight until it is brought in
  useEffect(() => {
    // From the day beside, this one lies on the other side; and it has a sign at each end that leads on, as it will have in the bar
    const made = beside && besidePieces?.length && !calm ? besideOf(planOf(besidePieces, width, false, { day: beside.day, before: true, after: true }), {}, toward < 0 ? 1 : -1) : null;
    runOnUI((near: typeof made) => {
      'worklet';
      sim.value.near = near;
      run();
    })(made);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `besideKey` is all that is read of it
  }, [besideKey, toward, width, calm]);
  const goneFrom = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(goneFrom.current), []);

  const hears = useRef(onHear);
  hears.current = (words) => {
    for (const { word, n } of words) {
      if (word === 'beside' && n) {
        clearTimeout(goneFrom.current);
        setToward(n < 0 ? -1 : 1);
      } else if (word === 'rest') {
        clearTimeout(goneFrom.current);
        goneFrom.current = setTimeout(() => setToward(0), LEAVES_MS);
      }
    }
    onHear(words);
  };
  const tell = useCallback((words: Heard[]) => hears.current(words), []);
  /** Passes on what the hand's reader has said since the last time. Taking the finger from the page, or leaving it, happens at once. */
  const listen = useCallback(() => {
    'worklet';
    const s = sim.value;
    const now = planV.value;
    const said = heard(s.hand);
    if (!said.length) return;
    const words: Heard[] = [];
    for (const { word, k, n, all } of said) {
      if (word === 'claim') s.manager?.activate();
      if (word === 'leave') {
        s.manager?.fail();
        handLost(s.hand);
        continue;
      }
      const { zoom } = s;
      if (word === 'pinch') {
        const was = pinchLands(zoom);
        if (now.days) pinchMove(zoom, n);
        // Felt at the moment from which letting go goes on to the next step
        if (now.days && pinchLands(zoom) !== was) words.push({ word: 'near', id: '', n: pinchLands(zoom) });
        continue;
      }
      if (word === 'pinched') {
        if (!now.days || !zoom.held) continue;
        const to = pinchEnd(zoom);
        // In again: into the day the fingers were over
        words.push(to === 0 && zoom.at >= 0 ? { word: 'into', id: '', n: zoom.at } : { word: 'level', id: '', n: to });
        if (to === 0 && zoom.at !== now.days.shown) s.waits = true;
        continue;
      }
      if (s.days && word !== 'claim' && word !== 'rest') {
        if (k < 0 || (word !== 'choose' && word !== 'open')) continue;
        zoom.sel = k;
        if (word === 'open') {
          if (now.days && k !== now.days.shown) s.waits = true;
          zoomTo(zoom, 0, k);
        }
        words.push({ word: word === 'open' ? 'into' : 'day', id: '', n: k });
        continue;
      }
      // The day beside comes from where the finger went
      if (word !== 'claim' && word !== 'rest' && word !== 'roll' && word !== 'sign' && word !== 'beside' && now.whole) continue;
      if (word === 'choose' || word === 'held' || word === 'open') s.sel = k;
      if (word === 'fill') keepSim(s, k, now.parts[k]![n] ?? 0);
      // What a sweep did stays full. A prayer in it was only picked up: it isn't logged, so it doesn't look so
      if (all && word === 'several') for (const j of all) if (!now.prayer[j]) keepSim(s, j, 1);
      if (word === 'move') putSim(s, n);
      // When the finger that opens came down
      words.push({ word, id: now.ids[k] ?? '', n: word === 'open' ? s.hand.t0 : n, ...(word === 'sign' ? { t0: s.hand.t0 } : null), ...(all ? { all: all.map((j) => now.ids[j]!) } : null) });
    }
    if (words.length) runOnJS(tell)(words);
  }, [sim, planV, tell]);

  const run = useCallback(() => {
    'worklet';
    const now = sim.value;
    if (now.running) return;
    now.running = true;
    now.loop += 1;
    const mine = now.loop;
    let last = 0;
    const tick = (t: number) => {
      const s = sim.value;
      if (s.gone || s.loop !== mine) return;
      const waits_ = handTick(s.hand, s.days ? grid : handV.value, Date.now());
      listen();
      const busy = stepSim(s, planV.value, last ? (t - last) / 1000 : 0.016);
      if (zoomTurned(s.zoom)) runOnJS(tell)([{ word: 'high', id: '', n: s.zoom.high ? 1 : 0 }]);
      last = t;
      s.running = busy || waits_;
      frame.value += 1;
      if (s.running) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [sim, planV, handV, frame, listen, grid, tell]);

  const kicked = useRef(kick);
  useEffect(() => {
    const kickAt = kick && kicked.current !== kick ? plan.ids.indexOf(kick.id) : -1;
    kicked.current = kick;
    runOnUI((next: SlidePlan, sel: number, leap: number) => {
      'worklet';
      const was = planV.value;
      const s = sim.value;
      if (was.day !== next.day || was.ids.join() !== next.ids.join()) {
        const made = newSim(next, sel, { sim: s, ids: was.day === next.day ? was.ids : [] }, was.day === next.day || !was.day ? 0 : next.day > was.day ? 1 : -1);
        made.clock = s.clock;
        made.running = s.running;
        made.loop = s.loop;
        sim.value = made;
      } else {
        agreeSim(s, was, next);
      }
      planV.value = next;
      // A finger that is on it chooses for itself
      const { mode } = sim.value.hand;
      if (mode === 'none' || mode === 'wait' || mode === 'over') sim.value.sel = sel;
      if (leap >= 0) kickSim(sim.value, next, leap);
      run();
    })(plan, at, kickAt);
  }, [plan, at, kick, planV, sim, run]);
  // The steps a button takes; two fingers have taken theirs already
  useEffect(() => {
    runOnUI((to: ZoomLevel, k: number, still: boolean) => {
      'worklet';
      const s = sim.value;
      s.waits = still;
      if (s.zoom.held) return;
      if (s.zoom.to !== to || (to === 0 && s.zoom.at !== k)) zoomTo(s.zoom, to, k);
      s.days = to > 0;
      run();
    })(level, shown, waits);
  }, [level, shown, waits, sim, run]);

  // It stops drawing when it goes, and goes on if it comes back: an effect can be run again without the bar being made anew
  useEffect(() => {
    const live = (on: boolean) =>
      runOnUI((yes: boolean) => {
        'worklet';
        const s = sim.value;
        if (yes && s.gone) s.running = false;
        s.gone = !yes;
        if (yes) run();
      })(on);
    live(true);
    return () => live(false);
  }, [sim, run]);

  const gesture = useMemo(() => {
    /** Every touch goes to one reader (day-hand.ts): it says when the bar takes the finger from the page, and what comes of it. */
    const down = (e: GestureTouchEvent, manager: GestureStateManager) => {
      'worklet';
      const s = sim.value;
      if (e.pointerType === BY_KEY) return manager.fail();
      s.manager = manager;
      const now = planV.value;
      const up = tall.value;
      for (const t of e.changedTouches) {
        handDown(s.hand, t.id, s.days && now.days ? dayUnder(s.zoom.z, now.days, s.zoom.at, t.x, t.y - up) : tapAt(s, now, t.x, t.y - up), t.x, t.y - up, Date.now(), s.days ? 0 : signAt(handV.value, t.x));
        const { hand } = s;
        if (hand.mode === 'pinch' && now.days && !s.zoom.held) pinchStart(s.zoom, now.days, (hand.x + hand.x2) / 2, (hand.y + hand.y2) / 2);
      }
      listen();
      run();
    };
    const move = (e: GestureTouchEvent) => {
      'worklet';
      const s = sim.value;
      const now = planV.value;
      const up = tall.value;
      for (const t of e.changedTouches) {
        if (s.days && now.days) handMove(s.hand, grid, t.id, t.x, t.y - up, Date.now(), dayUnder(s.zoom.z, now.days, s.zoom.at, t.x, t.y - up), now.base);
        else handMove(s.hand, handV.value, t.id, t.x, t.y - up, Date.now(), pieceAt(now, t.x), now.base);
      }
      listen();
      run();
    };
    const up = (e: GestureTouchEvent, manager: GestureStateManager) => {
      'worklet';
      const s = sim.value;
      const ours = s.hand.mode !== 'wait';
      for (const t of e.changedTouches) handUp(s.hand, s.days ? grid : handV.value, t.id, Date.now());
      listen();
      if (s.hand.mode === 'none') {
        if (ours) manager.end();
        else manager.fail();
      }
      run();
    };
    const lost = () => {
      'worklet';
      const s = sim.value;
      if (s.hand.mode === 'none') return;
      handLost(s.hand);
      listen();
      run();
    };
    return Gesture.Manual().withTestId('day-slide-hand').enabled(!plan.whole || !!plan.days).shouldCancelWhenOutside(false).hitSlop({ left: before ? MARGIN : 0, right: after ? MARGIN : 0 }).onTouchesDown(down).onTouchesMove(move).onTouchesUp(up).onTouchesCancelled(lost).onFinalize(lost);
  }, [plan.whole, plan.days, before, after, sim, planV, handV, run, listen, grid, tall]);

  // In a browser a held finger would scroll the page after all, or bring up a menu
  const node = useRef<View>(null);
  /** Two fingers on a trackpad, or the wheel with Ctrl: the same two steps. */
  const spread = useCallback(
    (apart: number, x: number, y: number, done: boolean) =>
      runOnUI(() => {
        'worklet';
        const s = sim.value;
        const now = planV.value;
        if (!now.days || (s.hand.mode !== 'none' && s.hand.mode !== 'over')) return;
        if (!s.zoom.held) pinchStart(s.zoom, now.days, x, y - tall.value);
        s.hand.says.push(done ? { word: 'pinched', k: -1, n: 0 } : { word: 'pinch', k: -1, n: apart });
        listen();
        run();
      })(),
    [sim, planV, tall, listen, run]
  );
  useEffect(
    () =>
      ownTouches(
        node.current,
        () => {
          const { mode } = sim.value.hand;
          return mode !== 'none' && mode !== 'wait' && mode !== 'page';
        },
        spread
      ),
    [sim, spread]
  );

  const piece = pieces[at];
  const cells = level > 0 ? days!.cells : null;
  const cellOn = on ?? shown;
  const said = cells ? `${cells[cellOn]!.name}, ${cells[cellOn]!.words}` : [[title, piece?.words].filter(Boolean).join(', '), left].filter(Boolean).join('. ');
  const go = (to: number) => pieces[to] && onChoose(pieces[to].id);
  const goDay = (to: number) => {
    if (cells?.[to]?.kind !== 'past') return;
    runOnUI((k: number) => {
      'worklet';
      sim.value.zoom.sel = k;
      run();
    })(to);
    onDayAt(to);
  };
  const onAction = (e: AccessibilityActionEvent) => {
    const { actionName } = e.nativeEvent;
    if (cells) {
      if (actionName === 'increment') goDay(cellOn + 1);
      else if (actionName === 'decrement') goDay(cellOn - 1);
      else if (actionName === 'activate') onInto(cellOn);
    } else if (actionName === 'increment') go(at + 1);
    else if (actionName === 'decrement') go(at - 1);
    else if (actionName === 'activate') onOpen(piece?.id);
    else if (actionName === 'do') onPress(piece?.id);
  };
  const colors = useMemo(() => pieceColors(theme), [theme]);
  const cellsSeen = days?.cells ?? null;
  // A day keeps its layer while it comes in, stands and leaves, so nothing of it is drawn anew on the way
  const layers = [leaving, { day, pieces }, beside && besidePieces ? { day: beside.day, pieces: besidePieces } : null].filter((l, i, all): l is { day: string; pieces: readonly SlidePiece[] } => !!l && all.findIndex((x) => x?.day === l.day) === i);
  // The view a finger lands on is as tall as the weeks; what is drawn in it stays where it is
  useEffect(() => {
    tall.value = level === 2 ? OVER : 0;
  }, [level, tall]);

  return (
    <GestureDetector gesture={gesture} touchAction="pan-y" userSelect="none">
      <View
        ref={(view) => {
          node.current = view;
          keepEdgeSwipes(view);
        }}
        collapsable={false}
        style={level === 2 ? styles.weeks : styles.pieces}
        testID="day-slide-bar"
        {...(cells
          ? {
              accessible: true,
              accessibilityRole: 'adjustable' as const,
              accessibilityLabel: level === 1 ? 'Seven days' : 'The last five weeks',
              accessibilityValue: { text: said },
              accessibilityHint: 'Moves through the days',
              accessibilityActions: [{ name: 'increment' }, { name: 'decrement' }, { name: 'activate', label: `Open ${cells[cellOn]!.name}` }],
              onAccessibilityAction: onAction,
              onAccessibilityTap: () => onInto(cellOn),
              ...ariaSlider({ at: cellOn + 1, of: cells.length, text: said, onMove: (to) => goDay(to - 1), onPress: () => onInto(cellOn) }),
            }
          : plan.whole || !pieces.length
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
        <View style={[styles.fillAll, level === 2 && styles.under]} pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <View style={styles.window}>
            <View style={styles.inWindow}>
              {layers.map((l) => (
                <Things key={l.day} day={l.day} pieces={l.pieces} chosen={l.day === day ? chosen : null} sim={sim} frame={frame} run={run} colors={colors} />
              ))}
            </View>
          </View>
          {dayBefore ? <Sign way={-1} width={width} sim={sim} frame={frame} /> : null}
          {dayAfter ? <Sign way={1} width={width} sim={sim} frame={frame} /> : null}
          {cellsSeen ? <DayCells cells={cellsSeen} sim={sim} frame={frame} /> : null}
          <Dot sim={sim} frame={frame} />
          <One sim={sim} frame={frame} />
          <Carried sim={sim} frame={frame} />
          <Amount words={amount} width={width} sim={sim} frame={frame} />
        </View>
      </View>
    </GestureDetector>
  );
}

interface Moving {
  sim: SharedValue<SlideSim>;
  frame: SharedValue<number>;
}

/** One day's things. Which of the two days that are drawn while one rolls into the other, `day` says. */
const Things = memo(function Things({ day, pieces, chosen, sim, frame, run, colors }: { day: string; pieces: readonly SlidePiece[]; chosen: string | null; run: () => void; colors: PieceColors } & Moving) {
  const styles = useStyles();
  const there = useAnimatedStyle(() => ({ opacity: thingsOf(sim, frame, day)?.seen ?? 0 }));
  return (
    <Animated.View style={[styles.fillAll, there]}>
      {pieces.map((p, k) => (
        <Piece key={p.id} day={day} k={k} state={p.state} sim={sim} frame={frame} {...colors} />
      ))}
      {pieces.map((p, k) => (p.prayer ? <Name key={p.id} day={day} k={k} id={p.id} name={p.short ?? p.name} on={p.id === chosen} sim={sim} frame={frame} run={run} /> : null))}
    </Animated.View>
  );
});

/** Where a day's things are drawn now: in the bar, or on their way out of it. Null for a day that isn't there yet. */
function thingsOf(sim: SharedValue<SlideSim>, frame: SharedValue<number>, day: string): Pick<SlideSim, 'x' | 'y' | 'ww' | 'hh' | 'left' | 'right' | 'sit' | 'fill' | 'nameX' | 'nameOn' | 'carried' | 'seen'> | null {
  'worklet';
  void frame.value;
  const s = sim.value;
  return s.day === day ? s : s.ghost?.day === day ? s.ghost : s.near?.day === day ? s.near : null;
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

const Piece = memo(function Piece({ day, k, state, sim, frame, off, offOn, soft, edge, clear }: { day: string; k: number; state: PieceState } & Moving & PieceColors) {
  const styles = useStyles();
  const place = useAnimatedStyle(() => {
    const s = thingsOf(sim, frame, day);
    if (!s || s.ww[k] === undefined) return { opacity: 0 };
    const tone = interpolateColor(Math.max(0, Math.min(1, s.sit[k]!)), [0, 1], [off, offOn]);
    return {
      opacity: 1,
      width: s.ww[k]!,
      height: s.hh[k]!,
      borderTopLeftRadius: s.left[k]!,
      borderBottomLeftRadius: s.left[k]!,
      borderTopRightRadius: s.right[k]!,
      borderBottomRightRadius: s.right[k]!,
      zIndex: s.carried === k ? 2 : 0,
      backgroundColor: state === 'later' ? clear : state === 'open' || state === 'missed' ? tone : soft,
      transform: [{ translateX: s.x[k]! }, { translateY: s.y[k]! }],
    };
  });
  const fill = useAnimatedStyle(() => {
    const s = thingsOf(sim, frame, day);
    const f = Math.max(0, Math.min(1, s?.fill[k] ?? 0));
    return { opacity: f > 0 ? 1 : 0, transform: [{ translateY: (1 - f) * (s?.hh[k] ?? 0) }] };
  });
  return (
    <Animated.View style={[styles.piece, place]} testID={`day-piece-${state}`}>
      <Animated.View style={[styles.fill, fill]} />
      {state === 'due' || state === 'later' ? <Edge day={day} k={k} due={state === 'due'} sim={sim} frame={frame} off={off} offOn={offOn} edge={edge} /> : null}
    </Animated.View>
  );
});

/**
 * The line round a prayer whose time it is, or hasn't come. A view of its own:
 * on Android a view that clips and then loses its border draws nothing inside
 * it any more, and the prayer would stay empty once it's logged.
 */
function Edge({ day, k, due, sim, frame, off, offOn, edge }: { day: string; k: number; due: boolean } & Moving & Pick<PieceColors, 'off' | 'offOn' | 'edge'>) {
  const styles = useStyles();
  const line = useAnimatedStyle(() => {
    const s = thingsOf(sim, frame, day);
    return {
      borderColor: due ? edge : interpolateColor(Math.max(0, Math.min(1, s?.sit[k] ?? 0)), [0, 1], [off, offOn]),
      borderTopLeftRadius: s?.left[k] ?? 0,
      borderBottomLeftRadius: s?.left[k] ?? 0,
      borderTopRightRadius: s?.right[k] ?? 0,
      borderBottomRightRadius: s?.right[k] ?? 0,
    };
  });
  return <Animated.View style={[styles.edge, due ? styles.due : styles.hollow, line]} />;
}

const Name = memo(function Name({ day, k, id, name, on, sim, frame, run }: { day: string; k: number; id: string; name: string; on: boolean; run: () => void } & Moving) {
  const styles = useStyles();
  const place = useAnimatedStyle(() => {
    const s = thingsOf(sim, frame, day);
    return { opacity: s?.nameOn[k] ?? 0, transform: [{ translateX: s?.nameX[k] ?? 0 }] };
  });
  const measured = (w: number) =>
    runOnUI((wide: number) => {
      'worklet';
      sim.value.wide[`${day} ${id}`] = wide;
      if (sim.value.day !== day || sim.value.nameW[k] === undefined || Math.abs(sim.value.nameW[k]! - wide) < 0.5) return;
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

/**
 * At an end of the bar that leads to another day: quiet, and out of the way as
 * soon as the day itself is seen coming. Today's right end leads nowhere and
 * has none.
 */
function Sign({ way, width, sim, frame }: { way: -1 | 1; width: number } & Moving) {
  const styles = useStyles();
  const place = useAnimatedStyle(() => {
    const s = seen(sim, frame);
    const other = s.hand.mode === 'carry' || s.hand.mode === 'paint' || s.hand.mode === 'fill';
    return { opacity: s.zoom.z !== 0 || other ? 0 : Math.max(0, 1 - Math.abs(s.shift) / 36), transform: [{ translateX: (way < 0 ? SIGN_OUT : width - SIGN_SIZE - SIGN_OUT) + s.shift * 0.2 }] };
  });
  return (
    <Animated.View style={[styles.sign, place]} testID={way < 0 ? 'day-slide-before' : 'day-slide-after'}>
      <Icon name={way < 0 ? 'chevron-left' : 'chevron-right'} size={SIGN_SIZE} color="lineStrong" />
    </Animated.View>
  );
}
const SIGN_SIZE = 18;
/** The glyph has room of its own round it: so its line stands on the page's margin. */
const SIGN_OUT = -6;

/** Under a chosen thing, which has no name there. */
function Dot({ sim, frame }: Moving) {
  const styles = useStyles();
  const place = useAnimatedStyle(() => {
    const s = seen(sim, frame);
    return { opacity: s.dotOn * s.seen, transform: [{ translateX: s.dotX }, { translateY: s.dotY }] };
  });
  return <Animated.View style={[styles.dot, place]} />;
}

/** Lies over the pieces once they have closed up, so that no line shows between them. */
function One({ sim, frame }: Moving) {
  const styles = useStyles();
  const over = useAnimatedStyle(() => {
    const s = seen(sim, frame);
    return { opacity: s.zoom.z !== 0 || s.shift !== 0 ? 0 : Math.max(0, (s.fuse - 0.94) / 0.06), transform: [{ translateY: MIDDLE - WHOLE_HEIGHT / 2 }] };
  });
  return <Animated.View style={[styles.one, over]} />;
}

/** Round the one that is out of the row, so that it is seen over the others. */
const RING = 3;
function Carried({ sim, frame }: Moving) {
  const styles = useStyles();
  const round = useAnimatedStyle(() => {
    const s = seen(sim, frame);
    const k = s.carried;
    if (k < 0 || s.ww[k] === undefined) return { opacity: 0 };
    return {
      opacity: Math.min(1, s.out[k]! * 1.5),
      width: s.ww[k]! + RING * 2,
      height: s.hh[k]! + RING * 2,
      borderRadius: s.left[k]! + RING,
      transform: [{ translateX: s.x[k]! - RING }, { translateY: s.y[k]! - RING }],
    };
  });
  return <Animated.View style={[styles.ring, round]} />;
}

const AMOUNT_WIDTH = 200;
/** So far over the thumb that fills it. */
const OVER_THUMB = 78;

/** "3 of 5 pages", over the thumb while it pulls a piece through its amounts. */
function Amount({ words, width, sim, frame }: { words: string | null; width: number } & Moving) {
  const styles = useStyles();
  const place = useAnimatedStyle(() => {
    const { hand } = seen(sim, frame);
    return { transform: [{ translateX: Math.max(0, Math.min(width - AMOUNT_WIDTH, hand.x - AMOUNT_WIDTH / 2)) }, { translateY: hand.y - OVER_THUMB }] };
  });
  if (!words) return null;
  return (
    <Animated.View style={[styles.amount, place]}>
      <View style={styles.amountWords}>
        <Text variant="label" weight={600} tabular color="onAccent" maxFontSizeMultiplier={NAMES_GROW} numberOfLines={1}>
          {words}
        </Text>
      </View>
    </Animated.View>
  );
}

/** What stands behind something else for a moment. */
function Dim({ on, gone = false, style, children }: { on: boolean; gone?: boolean; style: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const theme = useTheme();
  const t = useSharedValue(1);
  useEffect(() => {
    const to = gone ? 0 : on ? DIMMED : 1;
    t.value = theme.reduceMotion ? to : withTiming(to, { duration: theme.duration.fast, easing: theme.easing.standard });
  }, [on, gone, t, theme]);
  const faded = useAnimatedStyle(() => ({ opacity: t.value }));
  return (
    <Animated.View style={[style, faded]} pointerEvents={gone ? 'none' : 'auto'} aria-hidden={gone} importantForAccessibility={gone ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={gone}>
      {children}
    </Animated.View>
  );
}
const DIMMED = 0.15;

/** While days are shown the round button goes into the one that is named. */
function Into({ name, onPress }: { name: string; onPress: () => void }) {
  const theme = useTheme();
  const styles = useStyles();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Open ${name}`} onPress={onPress} testID="day-slide-into" style={styles.do}>
      {({ pressed }) => (
        <View style={[styles.disc, styles.doOther, pressed && !theme.reduceMotion && styles.doGives]}>
          <Icon name="chevron-right" size={BUTTON_ICON} color="accentInk" />
        </View>
      )}
    </Pressable>
  );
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
    // A mouse that pulls a piece up passes these words, and isn’t marking them
    all: Platform.OS === 'web' ? ({ userSelect: 'none' } as ViewStyle) : {},
    top: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: t.space[3], minHeight: t.space[5] },
    next: { flexShrink: 1 },
    count: { flexDirection: 'row', gap: t.space[1], overflow: 'hidden' },
    lens: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
    words: { flex: 1, minWidth: 0 },
    // The day runs from left to right in every layout
    bar: { height: BAR_HEIGHT, marginTop: t.space[2], direction: 'ltr' },
    pieces: { height: BAR_HEIGHT, cursor: 'pointer' },
    weeks: { height: BAR_HEIGHT + OVER, marginTop: -OVER, cursor: 'pointer' },
    fillAll: { ...corner, right: 0, bottom: 0 },
    under: { top: OVER },
    // What comes in from the side is seen up to the edge of the glass, and not over what stands beside the bar on a wide page
    window: { position: 'absolute', top: -OVER, bottom: -MARGIN, left: -MARGIN, right: -MARGIN, overflow: 'hidden' },
    inWindow: { position: 'absolute', top: OVER, bottom: MARGIN, left: MARGIN, right: MARGIN },
    sign: { ...corner, top: MIDDLE - SIGN_SIZE / 2 },
    side: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
    link: { textDecorationLine: 'underline' },
    piece: { ...corner, overflow: 'hidden' },
    edge: { ...corner, right: 0, bottom: 0 },
    hollow: { borderWidth: 1.5 },
    due: { borderWidth: 2 },
    fill: { ...corner, right: 0, height: FILL_HEIGHT, backgroundColor: t.colors.accent },
    name: { ...corner, top: NAMES_TOP },
    dot: { ...corner, width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: t.colors.ink },
    ring: { ...corner, zIndex: 3, borderWidth: 2, borderColor: t.colors.accent },
    amount: { ...corner, zIndex: 4, width: AMOUNT_WIDTH, alignItems: 'center' },
    amountWords: { paddingHorizontal: t.space[3], paddingVertical: t.space[1], borderRadius: t.radius.full, backgroundColor: t.colors.accent },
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
