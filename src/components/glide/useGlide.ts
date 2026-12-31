import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { I18nManager, Platform, useWindowDimensions, type View } from 'react-native';
import { Gesture, type GestureStateManager, type GestureTouchEvent, type ManualGesture } from 'react-native-gesture-handler';
import { runOnJS, runOnUI, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { ownTouches } from '@/components/web/own-touches';
import { spentClick, type SpentClick } from '@/components/web/spent-click';
import { useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';
import { keepEdgeSwipes } from '@/utils/system-bars';
import { EDGE, glideDown, glideLost, glideMove, glideSaid, glideUp, newGlide, thumbAt, trackOf, type Glide, type GlidePlace, type GlideRules, type GlideWord } from './glide';

/** A row as high as a thumb: a little beside it is still on its end, and well over or under it is off. */
const ROW: GlideRules = { beside: 24, over: 56, grip: false, rests: 0 };
/** The thumb comes to the finger, and goes to the choice it is let go on. */
const CATCH_MS = 140;
const LANDS = { duration: 320, dampingRatio: 0.82 };
/** On its way to a choice that was tapped it stretches a little, more for a longer way, and is itself again as it lands. */
const STRETCH = 0.16;
const STRETCH_FURTHER = 0.05;
/** Whoever holds the choice has answered by now; if it is another one the thumb goes back. */
const ANSWER_MS = 160;
/** A press this soon after a glide is what it left behind (web/spent-click takes a browser's own late one). */
const CLICK_MS = 80;
/** From the first of Apple's accessibility sizes, a finger that rests on a choice shows it large. */
const LARGE_TEXT = 1.6;
const RESTS_MS = 350;

/** What is drawn at the left end and then moved, also where the page reads from the right (there React Native swaps the two). */
export const FROM_LEFT = I18nManager.isRTL ? ({ right: 0 } as const) : ({ left: 0 } as const);

export interface GlideOptions {
  /** Where the choices are, once they have been measured; the same array as long as nothing moved. */
  places: readonly GlidePlace[] | null;
  /** The choice that stands, or -1. */
  at: number;
  /** Let go on another one: the same as pressing it. */
  onLand: (at: number) => void;
  /** Constant for the control. */
  rules?: Partial<GlideRules>;
  /** When the places change while it stands: put there at once, or moved there. */
  onResize?: 'still' | 'slide';
  /**
   * On Android a finger that comes down on the first choice's outer end would be the phone's way back. The row keeps
   * its own; beside it the way back is as it was. Not for chips, which can fill much of a sheet.
   */
  keepsEdges?: boolean;
  testID: string;
}

/** What draws a thumb: its middle and width are `goal` plus what is left of the way there. */
export interface GlideThumbValues {
  goal: SharedValue<number>;
  gap: SharedValue<number>;
  wide: SharedValue<number>;
  gapWide: SharedValue<number>;
  /** 0 to 1: a finger has it. */
  lift: SharedValue<number>;
  /** 0 or 1: there is one to show. */
  seen: SharedValue<number>;
  far: SharedValue<number>;
  way: SharedValue<number>;
}

export interface GlideControl extends GlideThumbValues {
  gesture: ManualGesture;
  /** For the view the gesture is on. */
  view: (view: View | null) => void;
  /** The choice to draw as the one: under the finger while it glides, else the one that stands. -1 for none. */
  shown: number;
  /** A finger is on it. */
  gliding: boolean;
  /** A choice's own press: nothing when it's only what a glide left behind. */
  press: (what: () => void) => void;
}

/**
 * Gliding along a row of choices: the one piece behind the tab bar, the segmented
 * controls, the section tabs, the days, the ratings and the chips (glide.ts says
 * what a finger means). The thumb goes with the finger on the UI thread, so it
 * keeps up while the app is busy. Each choice passed gives a light tick and the
 * one it is let go on a clear one (utils/haptics). Under reduced motion the thumb
 * steps from one to the next.
 *
 * It is another way to press them and never the only one: a tap, the keyboard
 * and a screen reader press the choices themselves.
 */
export function useGlide({ places, at, onLand, rules, onResize = 'still', keepsEdges = true, testID }: GlideOptions): GlideControl {
  const theme = useTheme();
  const calm = theme.reduceMotion;
  const { fontScale } = useWindowDimensions();
  const track = useMemo(() => trackOf(places ?? []), [places]);
  const rests = Platform.OS === 'ios' && fontScale >= LARGE_TEXT ? RESTS_MS : 0;
  const { beside = ROW.beside, over: above = ROW.over, grip = false } = rules ?? {};
  const rulesNow = useMemo<GlideRules>(() => ({ beside, over: above, grip, rests }), [beside, above, grip, rests]);

  const hand = useSharedValue<Glide>(useState(newGlide)[0]);
  const row = useSharedValue({ places: places ?? [], track, rules: rulesNow, calm });
  const home = useSharedValue(at);
  const goal = useSharedValue(0);
  const gap = useSharedValue(0);
  const wide = useSharedValue(0);
  const gapWide = useSharedValue(0);
  const lift = useSharedValue(0);
  const seen = useSharedValue(0);
  const far = useSharedValue(0);
  const way = useSharedValue(1);

  /** The choice under the finger; null when there is none. It stays a moment after it lands, until the choice itself has changed. */
  const [over, setOver] = useState<number | null>(null);
  const [gliding, setGliding] = useState(false);
  const now = useRef({ at, onLand, over: null as number | null, on: false, ended: 0, aim: at });
  now.current.at = at;
  now.current.onLand = onLand;
  const name = (n: number | null) => {
    now.current.over = n;
    setOver(n);
  };

  const { slow } = theme.duration;
  const { standard } = theme.easing;
  /** The thumb goes to a middle and a width, from wherever it is. */
  const put = useCallback(
    (middle: number, width: number, how: 'follow' | 'catch' | 'land' | 'slide' | 'still') => {
      'worklet';
      if (how === 'still') {
        gap.value = 0;
        gapWide.value = 0;
      } else if (how !== 'follow') {
        gap.value = gap.value + goal.value - middle;
        gapWide.value = gapWide.value + wide.value - width;
        const go = () => (how === 'land' ? withSpring(0, LANDS) : withTiming(0, { duration: how === 'catch' ? CATCH_MS : slow, easing: standard }));
        gap.value = go();
        gapWide.value = go();
      }
      goal.value = middle;
      wide.value = width;
    },
    [goal, gap, wide, gapWide, slow, standard]
  );

  // Where it stands, from outside: measured, or another choice made. Before the next picture, so that no row is seen without its thumb
  const last = useRef<{ at: number; places: typeof places }>({ at, places: null });
  useLayoutEffect(() => {
    const was = last.current;
    last.current = { at, places };
    row.value = { places: places ?? [], track, rules: rulesNow, calm };
    const place = places?.[at];
    const moved = was.places !== places;
    // A glide has already sent it there
    const told = now.current.aim === at && !moved;
    now.current.aim = at;
    const how = calm || !was.places?.length || (moved && onResize === 'still') || was.at < 0 ? 'still' : told ? 'none' : 'slide';
    const steps = Math.abs(at - was.at);
    runOnUI((middle: number, width: number, there: boolean) => {
      'worklet';
      home.value = at;
      // A finger that is on it has the thumb
      if (hand.value.mode === 'glide') return;
      seen.value = there ? 1 : 0;
      if (!there || how === 'none') return;
      put(middle, width, how);
      if (how === 'slide' && steps) {
        far.value = STRETCH + STRETCH_FURTHER * steps;
        way.value = 0;
        way.value = withTiming(1, { duration: slow, easing: standard });
      }
    })(place ? place.x + place.w / 2 : 0, place?.w ?? 0, !!place?.w);
    if (now.current.over !== null && !now.current.on) name(null);
  }, [at, places, track, rulesNow, calm, onResize, put, row, home, hand, seen, far, way, slow, standard]);

  const answer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(answer.current), []);
  const back = useCallback(() => {
    'worklet';
    const place = row.value.places[home.value];
    if (hand.value.mode === 'glide') return;
    if (place?.w) put(place.x + place.w / 2, place.w, row.value.calm ? 'still' : 'land');
    else seen.value = withTiming(0, { duration: CATCH_MS });
  }, [row, home, hand, put, seen]);

  const clicks = useRef<SpentClick | null>(null);
  const hear = (words: { word: GlideWord; n: number }[]) => {
    const it = now.current;
    for (const { word, n } of words) {
      if (word === 'claim') {
        clearTimeout(answer.current);
        it.on = true;
        it.over = null;
        setGliding(true);
      } else if (word === 'pass') {
        // Nothing has been passed yet when it begins on the one that stands
        if (n >= 0 && !(it.over === null && n === it.at)) haptics.pass();
        name(n);
      } else if (word === 'land' || word === 'lost') {
        it.on = false;
        it.ended = Date.now();
        clicks.current?.spent();
        setGliding(false);
        if (word === 'lost' || n === it.at) {
          name(null);
          continue;
        }
        haptics.land();
        it.aim = n;
        it.onLand(n);
        answer.current = setTimeout(() => {
          if (it.on) return;
          name(null);
          if (it.at !== n) {
            it.aim = it.at;
            runOnUI(back)();
          }
        }, ANSWER_MS);
      }
    }
  };
  const hears = useRef(hear);
  hears.current = hear;
  const tell = useCallback((words: { word: GlideWord; n: number }[]) => hears.current(words), []);

  const enabled = (places?.length ?? 0) > 1;
  const gesture = useMemo(() => {
    const ios = Platform.OS === 'ios';
    /** The thumb goes to a choice, or away where none stands. */
    const send = (n: number, how: 'catch' | 'land') => {
      'worklet';
      const { places: all, calm: still } = row.value;
      const place = all[n];
      if (place?.w) put(place.x + place.w / 2, place.w, still ? 'still' : how);
      else seen.value = withTiming(0, { duration: CATCH_MS });
    };
    /** Passes on what the finger has said. Taking it from the page, or leaving it, happens at once. `was` is the choice it was on before. */
    const listen = (manager: GestureStateManager | null, was = -1) => {
      'worklet';
      const g = hand.value;
      const { track: along, calm: still } = row.value;
      const words = glideSaid(g);
      for (const { word, n } of words) {
        if (word === 'claim') {
          manager?.activate();
          lift.value = still ? 0 : withTiming(1, { duration: CATCH_MS });
        } else if (word === 'leave') {
          manager?.fail();
        } else if (word !== 'pass') {
          lift.value = still ? 0 : withTiming(0, { duration: LANDS.duration });
          send(word === 'land' ? n : home.value, 'land');
        } else if (n < 0) {
          send(home.value, 'catch');
        } else if (still) {
          seen.value = 1;
          send(n, 'catch');
        } else if (was < 0) {
          // It comes to the finger; from then on it goes with it. Out of nowhere it is simply there
          const [middle, width] = thumbAt(along, g.x);
          put(middle, width, seen.value === 0 ? 'still' : 'catch');
          seen.value = withTiming(1, { duration: CATCH_MS });
        }
      }
      if (words.length) runOnJS(tell)(words);
    };
    const down = (e: GestureTouchEvent, manager: GestureStateManager) => {
      'worklet';
      const g = hand.value;
      for (const t of e.changedTouches) {
        // The way back to the page before is an iPhone's own, and Android takes the finger by itself
        if (ios && g.mode === 'none' && t.absoluteX < EDGE) return manager.fail();
        glideDown(g, t.id, t.x, t.y, Date.now());
      }
      listen(manager);
    };
    const move = (e: GestureTouchEvent, manager: GestureStateManager) => {
      'worklet';
      const g = hand.value;
      const { places: all, rules: r, track: along, calm: still } = row.value;
      const was = g.at;
      for (const t of e.changedTouches) {
        glideMove(g, all, r, home.value, t.id, t.x, t.y, Date.now());
        if (g.mode === 'glide' && !still && g.at >= 0 && was >= 0 && t.id === g.id) {
          const [middle, width] = thumbAt(along, g.x);
          put(middle, width, 'follow');
        }
      }
      listen(manager, was);
    };
    const up = (e: GestureTouchEvent, manager: GestureStateManager) => {
      'worklet';
      const g = hand.value;
      const ours = g.mode === 'glide';
      const { places: all, rules: r } = row.value;
      const was = g.at;
      for (const t of e.changedTouches) {
        // A quick finger can be further on as it lifts than when it was last heard of
        if (ours) glideMove(g, all, r, home.value, t.id, t.x, t.y, Date.now());
        glideUp(g, t.id);
      }
      listen(null, was);
      if (g.mode !== 'none') return;
      if (ours) manager.end();
      else manager.fail();
    };
    const lost = () => {
      'worklet';
      if (hand.value.mode === 'none') return;
      glideLost(hand.value);
      listen(null);
    };
    return Gesture.Manual().withTestId(testID).enabled(enabled).shouldCancelWhenOutside(false).onTouchesDown(down).onTouchesMove(move).onTouchesUp(up).onTouchesCancelled(lost).onFinalize(lost);
  }, [testID, enabled, hand, row, home, lift, seen, put, tell]);

  // In a browser a finger that glides would scroll the page after all
  const [node, setNode] = useState<View | null>(null);
  useEffect(() => ownTouches(node, () => hand.value.mode === 'glide'), [node, hand]);
  // Once it has been measured: before that the phone may not have the view yet, and would keep nothing
  const measured = enabled;
  useEffect(() => {
    if (keepsEdges && measured) keepEdgeSwipes(node);
  }, [keepsEdges, measured, node]);
  useEffect(() => {
    const own = spentClick(node);
    clicks.current = own;
    return own.stop;
  }, [node]);

  const press = useCallback((what: () => void) => {
    if (now.current.on || Date.now() - now.current.ended < CLICK_MS) return;
    what();
  }, []);

  return { gesture, view: setNode, shown: over !== null && over >= 0 ? over : at, gliding, press, goal, gap, wide, gapWide, lift, seen, far, way };
}
