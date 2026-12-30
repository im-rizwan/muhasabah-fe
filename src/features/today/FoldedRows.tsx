import { Fragment, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { FoldRow } from '@/components/ui/FoldRow';
import type { Day } from '@/features/shared/dates';
import { arrivalOf, folded, type FoldItem } from './fold';
import { useSteady } from './useSteady';

export interface FoldedRowsProps {
  items: readonly FoldItem[];
  /** How many open ones stand there before the rest is a press away. */
  show: number;
  /** What there is to do is known. Until then the list follows it. */
  ready: boolean;
  day: Day;
  /** The list's accessible name. */
  label: string;
  /** Something stands above the first row in the same card. */
  under?: boolean;
  /** Rows of another kind after them, each told whether it needs a line above it. */
  after?: (divider: boolean) => ReactNode;
}

/** A short list to tick off in a card, with the rest of it, and what was done already, one press away (fold.ts). */
export function FoldedRows({ items, show, ready, day, label, under = false, after }: FoldedRowsProps) {
  const [open, setOpen] = useState(false);
  const arrival = useSteady(arrivalOf(items), ready, day);
  const { first, hidden, behind } = folded(items, arrival, show);
  const shown = open ? [...first, ...hidden, ...behind] : first;
  const more = hidden.length + behind.length > 0;
  const done = behind.length ? `${behind.length} done` : undefined;
  return (
    <>
      {shown.length ? (
        <View accessibilityRole="list" accessibilityLabel={label}>
          {shown.map((item, i) => (
            <Fragment key={item.id}>{item.draw(under || i > 0)}</Fragment>
          ))}
        </View>
      ) : null}
      {more ? (
        <FoldRow
          more
          title={open ? 'Show less' : hidden.length ? `Show ${hidden.length} more` : done!}
          value={open || !hidden.length ? undefined : done}
          open={open}
          onPress={() => setOpen(!open)}
          divider={under || shown.length > 0}
        />
      ) : null}
      {after?.(under || shown.length > 0 || more)}
    </>
  );
}
