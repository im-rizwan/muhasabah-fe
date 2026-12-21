import { View } from 'react-native';
import { makeStyles } from '@/theme';
import { withAlpha } from '@/utils/color';

// Step and page dots from the screen HTML: 6px dots, 18px for done and
// current steps, 6px apart, accent on surface-sunken.
const DOT = 6;
const DOT_ON = 18;
const DOT_GAP = 6;
// On a card (the welcome pages in a wide web window) surface-sunken almost
// vanishes against the surface, so the resting dots take a soft strong line.
const ON_CARD_ALPHA = 0.45;

export interface DotsProps {
  /** How many dots. */
  count: number;
  /** Steps: dots 1..filled are long and accent. */
  filled?: number;
  /** Pages: only this dot (0-based) is long and accent. */
  current?: number;
  /** The accessible description, e.g. "Step 1 of 3". */
  label: string;
  /** The dots sit on a surface card, not the canvas. */
  onCard?: boolean;
}

/** Step progress in the auth flow (`filled`), and page position on the welcome screens (`current`). */
export function Dots({ count, filled = 0, current, label, onCard = false }: DotsProps) {
  const styles = useStyles();
  return (
    <View style={styles.row} accessible accessibilityRole="image" accessibilityLabel={label}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={[styles.dot, onCard && styles.dotOnCard, (current === undefined ? i < filled : i === current) && styles.on]} />
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: DOT_GAP },
  dot: { width: DOT, height: DOT, borderRadius: t.radius.full, backgroundColor: t.colors.surfaceSunken },
  dotOnCard: { backgroundColor: withAlpha(t.colors.lineStrong, ON_CARD_ALPHA) },
  on: { width: DOT_ON, backgroundColor: t.colors.accent },
}));
