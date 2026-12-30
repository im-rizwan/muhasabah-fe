import { memo } from 'react';
import { View } from 'react-native';
import { IconButton } from '@/components/ui/IconButton';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { versesText } from '@/features/worship/quran';
import { surah as surahOf } from '@/ledger/catalogue';
import { Ayah, AyahRun, Bismillah, opensWithBismillah } from '@/quran/Ayah';
import { indexOf, refText, type VerseRef } from '@/quran/places';
import type { Credit } from '@/quran/text';
import type { Quran } from '@/quran/useQuran';
import { makeStyles, size as sizes } from '@/theme';
import { arabicSize, wordSize, type Looks } from '../looks';
import type { Mode, Unit } from '../units';
import { useIsRead } from '../useReading';
import { VerseWords } from './VerseWords';

/** Everything a block needs besides itself. One object that changes only when what is shown does, so scrolling redraws nothing. */
export interface Shown {
  quran: Quran;
  looks: Looks;
  mode: Mode;
  /** The verse whose sheet is open. */
  chosen: VerseRef | null;
  /** Bookmarked verses, as "67:13". */
  marked: ReadonlySet<string>;
  onVerse: (ref: VerseRef) => void;
  onNote: (ref: VerseRef, note: number, count: number) => void;
}

export const creditLines = (c: Credit): string => `${c.language} translation, ${c.by}\n${c.version} · ${c.from}`;
export const creditLine = (c: Credit): string => `${c.language} translation, ${c.by}, ${c.version} · ${c.from}`;

/** A surah's name, how long it is, the bismillah, and whose translation this is (picture 04). */
function Opening({ surah, shown }: { surah: number; shown: Shown }) {
  const styles = useStyles();
  const s = surahOf(surah)!;
  return (
    <View style={styles.opening}>
      <View accessible accessibilityRole="header" accessibilityLabel={`${s.name}, ${versesText(s.verseCount)}`} style={styles.name}>
        <Text variant="arabicVerse" align="center">
          {s.arabicName}
        </Text>
        <Text variant="caption" color="inkMuted" align="center">
          {shown.mode === 'verses' ? versesText(s.verseCount) : `${s.name} · ${versesText(s.verseCount)}`}
        </Text>
      </View>
      {opensWithBismillah(surah) ? <Bismillah texts={shown.quran.texts} size={arabicSize(shown.looks)} /> : null}
      {shown.mode === 'verses' ? (
        <Text variant="caption" color="inkMuted" align="center">
          {creditLines(shown.quran.translation.credit)}
        </Text>
      ) : null}
    </View>
  );
}

/** One piece of the reader's list: a verse with its translation, or a stretch of the Arabic alone. */
export const UnitView = memo(function UnitView({ unit, shown }: { unit: Unit; shown: Shown }) {
  const styles = useStyles();
  const { quran, looks, mode, chosen, marked } = shown;
  const { surah, from, to, opens } = unit;
  if (mode === 'pages') {
    return (
      <View style={styles.page}>
        {opens ? <Opening surah={surah} shown={shown} /> : null}
        <AyahRun texts={quran.texts} surah={surah} from={from} to={to} size={arabicSize(looks)} chosen={chosen?.surah === surah ? chosen.verse : null} onPress={(verse) => shown.onVerse({ surah, verse })} />
      </View>
    );
  }
  const ref = { surah, verse: from };
  const isChosen = chosen?.surah === surah && chosen.verse === from;
  const isMarked = marked.has(refText(ref));
  return (
    <>
      {opens ? <Opening surah={surah} shown={shown} /> : null}
      <View style={[styles.verse, isChosen && styles.chosen]}>
        <View style={styles.head}>
          <VerseNumber verse={ref} marked={isMarked} />
          {isMarked ? <Icon name="bookmark" size={sizes.iconSm} color="accent" /> : null}
          <IconButton icon="more" label={`More for verse ${from}`} onPress={() => shown.onVerse(ref)} />
        </View>
        <Ayah texts={quran.texts} surah={surah} verse={from} size={arabicSize(looks)} />
        <VerseWords words={quran.translation.verses(surah)[from - 1]!} size={wordSize(looks)} onNote={(note, count) => shown.onNote(ref, note, count)} />
      </View>
    </>
  );
});

/** Its number, and a small check once it counts as read. It alone is drawn again then, and nothing on the page moves. */
function VerseNumber({ verse, marked }: { verse: VerseRef; marked: boolean }) {
  const styles = useStyles();
  const read = useIsRead(indexOf(verse));
  return (
    <View style={styles.ref}>
      <Text variant="caption" weight={500} color={read ? 'accentInk' : 'inkMuted'} accessibilityLabel={`${surahOf(verse.surah)!.name}, verse ${verse.verse}${marked ? ', bookmarked' : ''}${read ? ', read' : ''}`}>
        {refText(verse)}
      </Text>
      {read ? <Icon name="check" size={CHECK} color="accent" /> : null}
    </View>
  );
}
const CHECK = 14;

const useStyles = makeStyles((t) => ({
  opening: { gap: t.space[2], paddingHorizontal: t.space[5], paddingTop: t.space[5], paddingBottom: t.space[4] },
  name: { alignItems: 'center' },
  verse: { gap: t.space[1], paddingHorizontal: t.space[5], paddingBottom: t.space[4], borderTopWidth: 1, borderTopColor: t.colors.line },
  chosen: { backgroundColor: t.colors.accentSoft },
  head: { flexDirection: 'row', alignItems: 'center', marginRight: -t.space[3] },
  ref: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: t.space[1] },
  page: { paddingHorizontal: t.space[5], paddingBottom: t.space[2] },
}));
