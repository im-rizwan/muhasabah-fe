import { View } from 'react-native';
import { makeStyles } from '@/theme';
import { withAlpha } from '@/utils/color';

// Step and page dots from the screen HTML: 6px dots, 18px for done and
// current steps, 6px apart, accent when on.
const DOT = 6;
const DOT_ON = 18;
const DOT_GAP = 6;
// The resting dots: a soft strong line, so they show on the canvas and on a
// card, in light and dark (surface-sunken all but vanished on a dark canvas).
const REST_ALPHA = 0.45;

export interface DotsProps {
  /** How many dots. */
  count: number;
  /** Steps: dots 1..filled are long and accent. */
  filled?: number;
  /** Pages: only this dot (0-based) is long and accent. */
  current?: number;
  /** The accessible description, e.g. "Step 1 of 3". */
  label: string;
}

/** Step progress in the auth flow (`filled`), and page position on the welcome screens (`current`). */
export function Dots({ count, filled = 0, current, label }: DotsProps) {
  const styles = useStyles();
  return (
    <View style={styles.row} accessible accessibilityRole="image" accessibilityLabel={label}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={[styles.dot, (current === undefined ? i < filled : i === current) && styles.on]} />
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: DOT_GAP },
  dot: { width: DOT, height: DOT, borderRadius: t.radius.full, backgroundColor: withAlpha(t.colors.lineStrong, REST_ALPHA) },
  on: { width: DOT_ON, backgroundColor: t.colors.accent },
}));
