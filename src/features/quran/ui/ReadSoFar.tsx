import { Pressable } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { verseAt, refText } from '@/quran/places';
import { versesText } from '@/features/worship/quran';
import { makeStyles, useTheme } from '@/theme';
import { countOf, type Reading, type Run } from '../reading';
import { useRuns } from '../useReading';

/** "Read 1 to 12": the bar above says the surah. Over two of them "Read 67:28 to 68:4", and apart "Read 18 verses". */
export function soFar(runs: readonly Run[]): string {
  if (runs.length !== 1) return `Read ${versesText(countOf(runs))}`;
  const [a, b] = [verseAt(runs[0]!.from), verseAt(runs[0]!.to)];
  if (a.surah !== b.surah) return `Read ${refText(a)} to ${refText(b)}`;
  return a.verse === b.verse ? `Read verse ${a.verse}` : `Read ${a.verse} to ${b.verse}`;
}

/** What counts as read so far, small at the foot of the page. There as soon as leaving would ask, and never otherwise. A press logs it or changes it. */
export function ReadSoFar({ reading, bottom, onPress }: { reading: Reading; bottom: number; onPress: () => void }) {
  const styles = useStyles();
  const { reduceMotion } = useTheme();
  const runs = useRuns(reading);
  if (!runs.length) return null;
  const words = soFar(runs);
  return (
    <Animated.View entering={reduceMotion ? undefined : FadeIn} pointerEvents="box-none" style={[styles.place, { bottom }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={words} accessibilityHint="Logs it, or changes it" onPress={onPress} hitSlop={SLOP} style={({ pressed }) => [styles.pill, pressed && styles.pressed]}>
        <Icon name="check" size={ICON} color="accent" />
        <Text variant="caption" color="inkMuted" tabular maxFontSizeMultiplier={1.6}>
          {words}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

/** Its room under the last verse. */
export const SO_FAR_ROOM = 44;
const ICON = 14;
const SLOP = 10;

const useStyles = makeStyles((t) => ({
  place: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[1],
    minHeight: 28,
    paddingHorizontal: t.space[3],
    borderRadius: t.radius.full,
    borderWidth: 1,
    borderColor: t.colors.line,
    backgroundColor: t.colors.surfaceRaised,
  },
  pressed: { backgroundColor: t.colors.surfaceSunken },
}));
