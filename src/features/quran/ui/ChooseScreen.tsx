import { useRouter } from 'expo-router';
import { memo, useMemo, useState } from 'react';
import { FlatList, Pressable, useWindowDimensions, View } from 'react-native';
import { useScreenInsets } from '@/components/layout/screen-insets';
import { useWebColumn } from '@/components/layout/web-column';
import { Icon, type IconName } from '@/components/ui/Icon';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Text } from '@/components/ui/Text';
import { goBackOr } from '@/features/navigation';
import { searchSurahs, versesText } from '@/features/worship/quran';
import { surah as surahOf, SURAHS } from '@/ledger/catalogue';
import { JUZ_COUNT, juzStart, PAGE_COUNT, pageOf, pageStart, parseRef, type VerseRef } from '@/quran/places';
import { makeStyles } from '@/theme';
import { useQuranWays } from '../ways';
import { QuranBar } from './QuranBar';
import { SearchField } from '@/components/ui/SearchField';

type By = 'surahs' | 'juz' | 'pages';
const BY = [
  { value: 'surahs', label: 'Surahs' },
  { value: 'juz', label: 'Juz' },
  { value: 'pages', label: 'Pages' },
] as const satisfies { value: By; label: string }[];

interface Place {
  key: string;
  lead: string;
  icon?: IconName;
  title: string;
  subtitle: string;
  arabic?: string | null;
  /** Null: not a place, but a search for these words. */
  to: VerseRef | null;
  words?: string;
}

const surahPlace = (s: (typeof SURAHS)[number]): Place => ({ key: `s${s.number}`, lead: String(s.number), title: s.name, subtitle: `${s.meaning} · ${versesText(s.verseCount)}`, arabic: s.arabicName, to: { surah: s.number, verse: 1 } });
const from = (ref: VerseRef) => `${surahOf(ref.surah)!.name}, verse ${ref.verse}`;
const juzPlace = (n: number): Place => ({ key: `j${n}`, lead: String(n), title: `Juz ${n}`, subtitle: `${from(juzStart(n))} · Page ${pageOf(juzStart(n))}`, to: juzStart(n) });
const pagePlace = (n: number): Place => ({ key: `p${n}`, lead: String(n), title: `Page ${n}`, subtitle: from(pageStart(n)), to: pageStart(n) });

const ALL: Record<By, Place[]> = {
  surahs: SURAHS.map(surahPlace),
  juz: Array.from({ length: JUZ_COUNT }, (_, i) => juzPlace(i + 1)),
  pages: Array.from({ length: PAGE_COUNT }, (_, i) => pagePlace(i + 1)),
};

/** What someone typed, as places: a verse by its numbers, surahs by name, a juz or a page by number, and the words themselves. */
export function placesFor(typed: string): Place[] {
  const q = typed.trim();
  const ref = parseRef(q);
  if (ref) return [{ key: 'verse', lead: '', icon: 'quran', title: from(ref), subtitle: `Page ${pageOf(ref)}`, to: ref }];
  const tooFar = SURAHS[Number(/^(\d{1,3})\s*[:.]\s*\d+$/.exec(q)?.[1] ?? 0) - 1];
  if (tooFar) return [{ ...surahPlace(tooFar), subtitle: `It has ${versesText(tooFar.verseCount)}` }];
  const found = searchSurahs([...SURAHS] as Parameters<typeof searchSurahs>[0], q).map((s) => surahPlace(s as (typeof SURAHS)[number]));
  if (/^\d+$/.test(q)) {
    const n = Number(q);
    return [...found, ...(n >= 1 && n <= JUZ_COUNT ? [juzPlace(n)] : []), ...(n >= 1 && n <= PAGE_COUNT ? [pagePlace(n)] : [])];
  }
  return [...found, { key: 'words', lead: '', icon: 'search', title: `Search the verses for “${q}”`, subtitle: 'In Arabic and in the translation', to: null, words: q }];
}

/** Where to read (picture 03): the surahs, the juz and the pages of the King Fahd copy, and one field that takes any of them. */
export function ChooseScreen() {
  const styles = useStyles();
  const router = useRouter();
  const ways = useQuranWays();
  const insets = useScreenInsets();
  const { fontScale } = useWindowDimensions();
  const column = useWebColumn('reading');
  const [by, setBy] = useState<By>('surahs');
  const [typed, setTyped] = useState('');
  const places = useMemo(() => (typed.trim() ? placesFor(typed) : ALL[by]), [typed, by]);
  const go = (p: Place) => (p.to ? (ways.kept ? router.dismissTo(ways.read(p.to)) : router.push(ways.read(p.to))) : router.push(ways.search(p.words!)));
  return (
    <View style={styles.screen}>
      <QuranBar title="Quran" onBack={() => goBackOr(ways.out)} />
      <View style={[styles.top, column.container]}>
        <SearchField label="A surah, a verse or any words" placeholder={fontScale > 1.3 ? 'A surah or words' : 'A surah, 2:255, or any words'} value={typed} onChangeText={setTyped} onSubmitEditing={(e) => {
            // What stands in the field: a quick return comes before the list has caught up
            const [first] = e.nativeEvent.text.trim() ? placesFor(e.nativeEvent.text) : [];
            if (first) go(first);
          }} />
        {ways.kept ? null : (
          <Text variant="caption" color="inkMuted">
            Your own place, bookmarks and notes are here once you sign in.
          </Text>
        )}
        {typed.trim() ? null : <SegmentedControl label="Choose by" options={[...BY]} value={by} onChange={setBy} block />}
      </View>
      <FlatList
        key={typed.trim() ? 'typed' : by}
        data={places}
        keyExtractor={(p) => p.key}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={12}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom }, column.container]}
        renderItem={({ item, index }) => <PlaceRow place={item} first={index === 0} last={index === places.length - 1} onPress={() => go(item)} />}
      />
    </View>
  );
}

const PlaceRow = memo(function PlaceRow({ place, first, last, onPress }: { place: Place; first: boolean; last: boolean; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[place.title === `Juz ${place.lead}` || place.title === `Page ${place.lead}` ? '' : place.lead, place.title, place.subtitle].filter(Boolean).join(', ')}
      onPress={onPress}
      style={({ pressed }) => [styles.row, first && styles.first, last && styles.last, pressed && styles.pressed]}
    >
      <View style={styles.lead}>
        {place.icon ? (
          <Icon name={place.icon} color="inkMuted" />
        ) : (
          <Text variant="caption" color="inkMuted" tabular>
            {place.lead}
          </Text>
        )}
      </View>
      <View style={styles.words}>
        <Text>{place.title}</Text>
        <Text variant="caption" color="inkMuted">
          {place.subtitle}
        </Text>
      </View>
      {place.arabic ? <Text variant="arabicInline">{place.arabic}</Text> : null}
    </Pressable>
  );
});

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.colors.canvas },
  top: { gap: t.space[3], paddingHorizontal: t.space[5], paddingTop: t.space[2], paddingBottom: t.space[4] },
  list: { paddingHorizontal: t.space[5] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    minHeight: 64,
    paddingHorizontal: t.space[4],
    paddingVertical: t.space[2],
    backgroundColor: t.colors.surface,
    borderColor: t.colors.line,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 1,
  },
  first: { borderTopWidth: 1, borderTopLeftRadius: t.radius.md, borderTopRightRadius: t.radius.md },
  last: { borderBottomLeftRadius: t.radius.md, borderBottomRightRadius: t.radius.md },
  pressed: { backgroundColor: t.colors.surfaceSunken },
  lead: { minWidth: 28, alignItems: 'center' },
  words: { flex: 1 },
}));
