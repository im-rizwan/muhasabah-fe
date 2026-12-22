import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { LIST_ITEM } from '@/components/web/aria';
import { isHovered, usePressFade } from '@/components/web/hover';
import { makeStyles, size as sizes, useTheme } from '@/theme';
import { RIPPLE_ON_SURFACE, withAlpha } from '@/utils/color';
import { Icon } from './Icon';
import { Mark, MARK_SIZE, MarkButton, type MarkState } from './Mark';

export interface CheckRowProps {
  state: MarkState;
  /** How much of an amount is done, 0 to 1 (Mark's `progress`). */
  progress?: number;
  /** The circle's accessible name, e.g. "Dhuhr: Prayed". */
  markLabel: string;
  /** What a press on the circle does, for screen readers. */
  markHint?: string;
  /** Mark it, or take the mark back. Without it the circle only shows the state. */
  onMark?: () => void;
  /** The rest of the row: opens the details. */
  onPress?: () => void;
  pressLabel?: string;
  /** Not yet: neither the circle nor the row can be pressed. */
  disabled?: boolean;
  divider?: boolean;
  /** The words, and anything at the end of the row. */
  children: ReactNode;
}

const ROW_MIN_HEIGHT = 60;
// The circle's edge lines up with the text inset of other cards (space-4), so its 48 target is pulled out to match
const PULL = (sizes.targetMin - MARK_SIZE) / 2;

/**
 * A row you can tick off: the circle marks it done (or takes that back), the
 * rest of the row opens it. Two targets side by side, each at least 48, with
 * no gap between them to miss in. Prayers and tasks are both made of these.
 */
export function CheckRow({ state, progress, markLabel, markHint, onMark, onPress, pressLabel, disabled = false, divider = false, children }: CheckRowProps) {
  const theme = useTheme();
  const styles = useStyles();
  const fade = usePressFade();
  return (
    <View style={[styles.row, divider && styles.divider]} {...LIST_ITEM}>
      {onMark ? (
        <MarkButton state={state} progress={progress} label={markLabel} hint={markHint} onPress={onMark} disabled={disabled} style={styles.mark} />
      ) : (
        // Read-only: the state is still spoken, with no action to offer.
        <View accessible accessibilityLabel={markLabel} style={[styles.markBox, styles.mark]}>
          <Mark state={state} progress={progress} />
        </View>
      )}
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={pressLabel}
          accessibilityHint="Opens the details"
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={onPress}
          android_ripple={disabled ? undefined : { color: withAlpha(theme.colors.accent, RIPPLE_ON_SURFACE) }}
          style={(s) => [styles.rest, fade, (s.pressed || isHovered(s)) && !disabled && styles.pressed]}
        >
          {children}
          {/* Kept, unseen, on a row that can't be opened yet, so what's at the end of every row lines up */}
          <Icon name="chevron-right" size={sizes.iconSm} color="inkMuted" style={disabled ? styles.unseen : undefined} />
        </Pressable>
      ) : (
        <View style={styles.rest}>{children}</View>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: ROW_MIN_HEIGHT, paddingLeft: t.space[4] },
  divider: { borderTopWidth: 1, borderTopColor: t.colors.line },
  mark: { marginLeft: -PULL },
  markBox: { width: t.size.targetMin, height: t.size.targetMin, alignItems: 'center', justifyContent: 'center' },
  rest: {
    flex: 1,
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2],
    paddingLeft: t.space[4] - PULL,
    paddingRight: t.space[3],
    paddingVertical: t.space[2],
  },
  pressed: { backgroundColor: t.colors.surfaceSunken },
  unseen: { opacity: 0 },
}));
