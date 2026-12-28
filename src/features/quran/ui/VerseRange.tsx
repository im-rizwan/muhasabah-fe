import { View } from 'react-native';
import { Text } from '@/components/ui/Text';
import { Stepper } from '@/components/ui/Stepper';
import { CountRow } from '@/features/shared/FormParts';
import { indexOf, refText, VERSE_COUNT, verseAt, versesIn } from '@/quran/places';
import { pieces } from '@/quran/text';
import type { Quran } from '@/quran/useQuran';
import { makeStyles } from '@/theme';

/** The first and the last verse, a step or a typed number at a time. Over two surahs a verse is said with its surah. */
export function VerseRange({ from, to, quran, onChange }: { from: number; to: number; quran?: Quran | null; onChange: (from: number, to: number) => void }) {
  const styles = useStyles();
  const { surah } = verseAt(from);
  const one = verseAt(to).surah === surah;
  // Within one surah the steppers count its verses, so a number can be typed; else they go through the whole Quran
  const start = one ? indexOf({ surah, verse: 1 }) - 1 : 0;
  const end = one ? versesIn(surah) : VERSE_COUNT - 1;
  const kind = one ? { typed: true } : { format: (at: number) => refText(verseAt(at)) };
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <CountRow label="From verse">
          <Stepper label="From verse" value={from - start} min={one ? 1 : 0} max={to - start} onChange={(v) => onChange(v + start, to)} lessWord="earlier" moreWord="later" {...kind} />
        </CountRow>
      </View>
      <View style={[styles.row, styles.second]}>
        <CountRow label="To verse">
          <Stepper label="To verse" value={to - start} min={from - start} max={end} onChange={(v) => onChange(from, v + start)} lessWord="earlier" moreWord="later" {...kind} />
        </CountRow>
        {quran ? (
          <Text variant="caption" color="inkMuted" numberOfLines={1} style={styles.words}>
            {beginning(quran, to)}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** The translation of a verse, cut off by the line it stands on. */
const beginning = (quran: Quran, index: number): string => {
  const { surah, verse } = verseAt(index);
  return pieces(quran.translation.verses(surah)[verse - 1]!).map((p) => ('text' in p ? p.text : '')).join('');
};

const useStyles = makeStyles((t) => ({
  card: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md },
  row: { paddingHorizontal: t.space[4], paddingVertical: t.space[2] },
  words: { paddingBottom: t.space[1] },
  second: { borderTopWidth: 1, borderTopColor: t.colors.line },
}));
