import { useRouter } from 'expo-router';
import { useDeferredValue, useMemo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useScreenInsets } from '@/components/layout/screen-insets';
import { useWebColumn } from '@/components/layout/web-column';
import { Loader } from '@/components/ui/Loader';
import { Notice } from '@/components/ui/Notice';
import { Text } from '@/components/ui/Text';
import { versesText } from '@/features/worship/quran';
import { useDelayed } from '@/features/shared/useDelayed';
import { Ayah } from '@/quran/Ayah';
import { pageOf, refText, type VerseRef } from '@/quran/places';
import { findVerses } from '@/quran/search';
import { useQuran, type Quran } from '@/quran/useQuran';
import { makeStyles } from '@/theme';
import { arabicSize, useLooks, wordSize, type Looks } from '../looks';
import { goBackOr } from '@/features/navigation';
import { verseName } from '../share';
import { useQuranWays } from '../ways';
import { QuranBar } from './QuranBar';
import { SearchField } from '@/components/ui/SearchField';
import { creditLine } from './UnitView';
import { VerseWords } from './VerseWords';

/** Verses by their words (picture 08). It all happens on the device: nothing anyone looks for is sent. */
export function SearchScreen({ first }: { first: string }) {
  const styles = useStyles();
  const router = useRouter();
  const ways = useQuranWays();
  const insets = useScreenInsets();
  const column = useWebColumn('reading');
  const { quran, failed, retry } = useQuran();
  const { looks } = useLooks();
  const [typed, setTyped] = useState(first);
  // Typing never waits for the search
  const words = useDeferredValue(typed.trim());
  const found = useMemo(() => (quran && words ? findVerses(quran.texts, quran.translation, words) : []), [quran, words]);
  const waiting = useDelayed(!quran && !failed);
  const said = !words ? 'Words in Arabic, or in the translation.' : found.length ? versesText(found.length) : `No verse has “${words}”. Try fewer words, or another spelling.`;
  return (
    <View style={styles.screen}>
      <QuranBar title="Search" onBack={() => goBackOr(ways.choose)} />
      <View style={[styles.top, column.container]}>
        <SearchField label="Words to look for" placeholder="Words from a verse" value={typed} onChangeText={setTyped} autoFocus={!first} />
        {quran ? (
          <Text variant="caption" color="inkMuted" accessibilityLiveRegion="polite">
            {said}
          </Text>
        ) : null}
      </View>
      {failed ? (
        <View style={[styles.top, column.container]}>
          <Notice title="The Quran couldn’t load" icon="alert" actionLabel="Try again" onAction={retry}>
            Check your connection. Once it has loaded on this page, it works without one.
          </Notice>
        </View>
      ) : quran ? (
        <FlatList
          data={found}
          keyExtractor={refText}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          initialNumToRender={6}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom }, column.container]}
          renderItem={({ item }) => <Found verse={item} quran={quran} looks={looks} onPress={() => router.push(ways.read(item))} />}
          ListFooterComponent={
            found.length ? (
              <Text variant="caption" color="inkMuted">
                {creditLine(quran.translation.credit)}
              </Text>
            ) : null
          }
        />
      ) : (
        <View style={styles.waiting}>{waiting ? <Loader label="Opening the Quran" /> : null}</View>
      )}
    </View>
  );
}

function Found({ verse, quran, looks, onPress }: { verse: VerseRef; quran: Quran; looks: Looks; onPress: () => void }) {
  const styles = useStyles();
  const words = quran.translation.verses(verse.surah)[verse.verse - 1]!;
  return (
    <Pressable accessibilityRole="button" accessibilityHint="Opens it in the Quran" onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={styles.head}>
        <Text variant="label" style={styles.name}>
          {verseName(verse)}
        </Text>
        <Text variant="caption" color="inkMuted">
          {`Page ${pageOf(verse)}`}
        </Text>
      </View>
      <Ayah texts={quran.texts} surah={verse.surah} verse={verse.verse} size={arabicSize(looks)} />
      <VerseWords words={words} size={wordSize(looks)} />
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.colors.canvas },
  top: { gap: t.space[3], paddingHorizontal: t.space[5], paddingTop: t.space[2], paddingBottom: t.space[3] },
  list: { paddingHorizontal: t.space[5], gap: t.space[3] },
  waiting: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: { gap: t.space[1], padding: t.space[4], borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md, backgroundColor: t.colors.surfaceRaised },
  pressed: { backgroundColor: t.colors.surfaceSunken },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: t.space[3] },
  name: { flex: 1 },
}));
