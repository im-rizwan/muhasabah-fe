import { useMemo } from 'react';
import { Platform, Pressable, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Text } from '@/components/ui/Text';
import { makeStyles } from '@/theme';
import { BEADS, beadPositions, countText, litBeads, roundsCaption } from '../dhikr';

/** DK-Counter: a 272pt circle, 8pt beads 10pt in from the edge. */
export const COUNTER_SIZE = 272;
const BEAD = 8;
const BEAD_INSET = 10 + BEAD / 2;
/** Absolute children sit inside the 1pt line. */
const BORDER = 1;

/** A light tap each count, a slightly stronger one at every 33 (flows/07). */
export function countHaptic(next: number): void {
  if (Platform.OS === 'web') return;
  const style = next > 0 && next % BEADS === 0 ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light;
  Haptics.impactAsync(style).catch(() => undefined);
}

export interface DhikrCounterProps {
  count: number;
  /** The chosen dhikr's name, for the screen reader. */
  name: string;
  /** From the API (dhikr-types arabicText); none for a dhikr the person added. */
  arabicText?: string | null;
  onCount: () => void;
}

/**
 * The whole circle is the button. Beads fill around the edge, 33 to a round,
 * then start again. No sound, no celebration, no target.
 */
export function DhikrCounter({ count, name, arabicText, onCount }: DhikrCounterProps) {
  const styles = useStyles();
  const beads = useMemo(() => beadPositions(COUNTER_SIZE, BEAD_INSET), []);
  const lit = litBeads(count);
  return (
    <Pressable
      onPress={onCount}
      accessibilityRole="button"
      accessibilityLabel={`Count one more. ${name}, ${countText(count)} so far`}
      style={({ pressed }) => [styles.circle, pressed && styles.pressed]}
    >
      {beads.map((b, i) => (
        <View
          key={i}
          importantForAccessibility="no"
          accessibilityElementsHidden
          style={[styles.bead, { left: b.x - BEAD / 2 - BORDER, top: b.y - BEAD / 2 - BORDER }, i < lit ? styles.beadLit : styles.beadOff]}
        />
      ))}
      <View style={styles.centre} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {arabicText ? (
          <Text variant="arabicInline" color="inkMuted" align="center">
            {arabicText}
          </Text>
        ) : null}
        <Text variant="display" tabular align="center" testID="dhikr-count">
          {countText(count)}
        </Text>
        <Text variant="caption" color="inkMuted" align="center">
          {roundsCaption(count)}
        </Text>
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  circle: {
    alignSelf: 'center',
    width: COUNTER_SIZE,
    height: COUNTER_SIZE,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.surfaceRaised,
    borderWidth: BORDER,
    borderColor: t.colors.line,
    boxShadow: t.shadows.raised,
  },
  pressed: { backgroundColor: t.colors.surface },
  bead: { position: 'absolute', width: BEAD, height: BEAD, borderRadius: t.radius.full },
  beadLit: { backgroundColor: t.colors.accent },
  beadOff: { backgroundColor: t.colors.line },
  centre: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: t.space[1], paddingHorizontal: t.space[8] },
}));
