import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import type { GlidePlace, GlideRules } from './glide';
import { useGlide } from './useGlide';

/** Chips stand close together and wrap: a little beside one is still on it, further off is off. */
const CHIPS: Partial<GlideRules> = { beside: 20, over: 20 };

interface Spot {
  place: GlidePlace;
  on: boolean;
  choose: () => void;
}

interface Row {
  /** Tells where one is, or that it has gone. */
  set: (id: object, spot: Spot | null) => void;
  /** The one under the finger, while there is one. */
  over: object | null;
  press: (what: () => void) => void;
}

const RowContext = createContext<Row | null>(null);

export interface GlideRowProps {
  /** The group's name for a screen reader. Leave it out where a view around it has it. */
  label?: string;
  /** As which it's read out: one of which one is chosen, unless it's more than that. */
  role?: 'radiogroup' | 'group';
  style?: StyleProp<ViewStyle>;
  /** Choices of which one is chosen, each a direct child: Chip, or anything with `useGlideSpot`. */
  children: ReactNode;
}

/**
 * Choices of different widths, wrapped over as many lines as they need, of which
 * one is chosen: a finger can glide over them and let go on the one it wants
 * (useGlide). For choices of which several can be chosen use a plain View: there
 * a finger that passes over them would not know which to change.
 */
export function GlideRow({ label, role = 'radiogroup', style, children }: GlideRowProps) {
  const spots = useRef(new Map<object, Spot>()).current;
  const [places, setPlaces] = useState<GlidePlace[]>([]);
  const [ids, setIds] = useState<object[]>([]);
  const [at, setAt] = useState(-1);
  const due = useRef(false);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  const row = useMemo(() => {
    // Each says where it is by itself; they are read together, once
    const read = () => {
      due.current = false;
      if (!live.current) return;
      const all = [...spots];
      setIds((was) => (was.length === all.length && was.every((id, i) => id === all[i]![0]) ? was : all.map(([id]) => id)));
      setPlaces((was) => (was.length === all.length && all.every(([, s], i) => same(s.place, was[i]!)) ? was : all.map(([, s]) => s.place)));
      setAt(all.findIndex(([, s]) => s.on));
    };
    return (id: object, spot: Spot | null) => {
      if (spot) spots.set(id, spot);
      else spots.delete(id);
      if (due.current) return;
      due.current = true;
      queueMicrotask(read);
    };
  }, [spots]);

  const glide = useGlide({
    places,
    at,
    rules: CHIPS,
    onLand: (n) => {
      const id = ids[n];
      if (id) spots.get(id)?.choose();
    },
    keepsEdges: false,
    testID: 'glide-row',
  });
  const { shown, gliding, press } = glide;
  const over = gliding ? (ids[shown] ?? null) : null;
  const value = useMemo<Row>(() => ({ set: row, over, press }), [row, over, press]);
  return (
    <RowContext.Provider value={value}>
      <GestureDetector gesture={glide.gesture} touchAction="pan-y" userSelect="none">
        <View ref={glide.view} collapsable={false} style={style} {...(label ? { ...(role === 'group' ? { role } : { accessibilityRole: role }), accessibilityLabel: label } : null)}>
          {children}
        </View>
      </GestureDetector>
    </RowContext.Provider>
  );
}

const same = (a: GlidePlace, b: GlidePlace): boolean => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

export interface GlideSpot {
  onLayout?: (e: LayoutChangeEvent) => void;
  /** A finger is on this one. */
  over: boolean;
  /** A finger is on the row, on another one. */
  passed: boolean;
  /** Goes round the choice's own press. */
  press: (what: () => void) => void;
  /** Whether it is in a row to glide along. */
  within: boolean;
}

const straight = (what: () => void): void => what();

/** One choice of a GlideRow. `choose` null: it can't be chosen by gliding (it's disabled, or it opens something). */
export function useGlideSpot(on: boolean, choose: (() => void) | null): GlideSpot {
  const row = useContext(RowContext);
  const [id] = useState(() => ({}));
  const place = useRef<GlidePlace | null>(null);
  const latest = useRef(choose);
  latest.current = choose;
  const takes = choose !== null;
  const set = row?.set;
  const tell = useMemo(
    () => () => {
      if (!set || !place.current) return;
      // Without a width no finger is ever on it, but the thumb knows that it's the one that stands
      set(id, { place: takes ? place.current : { ...place.current, w: 0 }, on, choose: () => latest.current?.() });
    },
    [set, id, takes, on]
  );
  useEffect(tell, [tell]);
  useEffect(() => () => set?.(id, null), [set, id]);
  return {
    onLayout: row
      ? (e) => {
          const { x, y, width: w, height: h } = e.nativeEvent.layout;
          place.current = { x, y, w, h };
          tell();
        }
      : undefined,
    over: row?.over === id,
    passed: !!row?.over && row.over !== id,
    press: row?.press ?? straight,
    within: !!row,
  };
}
