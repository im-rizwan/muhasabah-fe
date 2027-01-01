import { Fragment, useState } from 'react';
import { View } from 'react-native';
import { FoldRow } from '@/components/ui/FoldRow';
import type { Day } from '@/features/shared/dates';
import { opened, type RoutineGroup } from './fold';
import { useSteady } from './useSteady';

export interface OtherRoutinesProps {
  groups: readonly RoutineGroup[];
  /** How many rows of them there is room for before the later ones are one line each. */
  room: number;
  /** What there is to do is known. */
  ready: boolean;
  day: Day;
  /** Something stands above the first one in the same card. */
  under: boolean;
  /** A day gone by: all of it is what they came to see. */
  all?: boolean;
}

/**
 * The routines that are on beside the main one, each under its own name, below
 * what the main one has. The name opens and closes its rows, so three of them
 * are three lines when the day is full, and never stand over the main routine.
 */
export function OtherRoutines({ groups, room, ready, day, under, all = false }: OtherRoutinesProps) {
  const first = useSteady(opened(groups, room), ready, day);
  const [pressed, setPressed] = useState<Readonly<Record<string, boolean>>>({});
  return (
    <>
      {groups.map((g, n) => {
        // One that came while they were here is seen
        const open = pressed[g.id] ?? (all || (first[g.id] ?? true));
        return (
          <Fragment key={g.id}>
            <FoldRow
              band
              title={g.name}
              value={g.of ? (g.left ? `${g.of - g.left} of ${g.of} done` : 'All done') : undefined}
              open={open}
              onPress={() => setPressed({ ...pressed, [g.id]: !open })}
              divider={under || n > 0}
            />
            {open ? (
              <View accessibilityRole="list" accessibilityLabel={g.name}>
                {g.items.map((item) => (
                  <Fragment key={item.id}>{item.draw(true)}</Fragment>
                ))}
              </View>
            ) : null}
          </Fragment>
        );
      })}
    </>
  );
}
