import { View, type StyleProp, type ViewStyle } from 'react-native';
import type { PresenceLevel } from '@/components/ui/RhythmCalendar';
import { makeStyles, useTheme, type ColorName } from '@/theme';

export const SHADES: readonly ColorName[] = ['presence0', 'presence1', 'presence2', 'presence3', 'presence4'];

/** One day's square: the deeper, the more. Outlined when the day is still ahead, or from before the person began. */
export function Square({ level, style }: { level: PresenceLevel | null; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  const theme = useTheme();
  return <View style={[styles.square, level === null ? styles.outline : { backgroundColor: theme.colors[SHADES[level]!] }, style]} />;
}

/** "Quiet ▢▢▢▢▢ Present": what the shades run from and to. */
export const LEVELS: readonly PresenceLevel[] = [0, 1, 2, 3, 4];

const useStyles = makeStyles((t) => ({
  square: { borderRadius: t.radius.xs },
  outline: { borderWidth: 1, borderColor: t.colors.line },
}));
