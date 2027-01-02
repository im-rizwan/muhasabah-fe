import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useScreenInsets } from '@/components/layout/screen-insets';
import { useWebColumn } from '@/components/layout/web-column';
import { GlideRow } from '@/components/glide/GlideRow';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Loader } from '@/components/ui/Loader';
import { Notice } from '@/components/ui/Notice';
import { Text } from '@/components/ui/Text';
import type { QuranKept } from '@/api/worship';
import { goBackOr } from '@/features/navigation';
import { shortDay } from '@/features/routine/words';
import { today } from '@/features/shared/dates';
import { PrivateLine } from '@/features/shared/FormParts';
import { useDelayed } from '@/features/shared/useDelayed';
import { useQuranKept } from '@/features/worship/queries';
import { surah as surahOf } from '@/ledger/catalogue';
import { Ayah } from '@/quran/Ayah';
import { indexOf, pageOf, refText, type VerseRef } from '@/quran/places';
import { useQuran, type Quran } from '@/quran/useQuran';
import { makeStyles, size as sizes } from '@/theme';
import { NOTE_SIZE } from '../looks';
import { QURAN_HOME, readHref } from '../routes';
import { verseName } from '../share';
import { QuranBar } from './QuranBar';

type Which = 'all' | 'marks' | 'notes';
const WHICH = [
  { value: 'all', label: 'All' },
  { value: 'marks', label: 'Bookmarks' },
  { value: 'notes', label: 'Notes' },
] as const satisfies { value: Which; label: string }[];
/** Places to go back to: the last few, not a history. */
const BEFORE = 5;

interface Kept extends VerseRef {
  marked: boolean;
  note?: { text: string; date: string };
  at: number;
}

/** A card for each verse that is marked, written about, or both; the newest first. */
export function keptVerses(kept: QuranKept, which: Which): Kept[] {
  const verses = new Map<number, Kept>();
  for (const m of kept.marks) verses.set(indexOf(m), { surah: m.surah, verse: m.verse, marked: true, at: m.at });
  for (const n of kept.notes) {
    const was = verses.get(indexOf(n));
    verses.set(indexOf(n), { surah: n.surah, verse: n.verse, marked: !!was, note: { text: n.text, date: n.date }, at: Math.max(n.at, was?.at ?? 0) });
  }
  return [...verses.values()].filter((v) => which === 'all' || (which === 'marks' ? v.marked : v.note)).sort((a, b) => b.at - a.at);
}

/** Bookmarks, private notes, and where someone was reading before (picture 09). */
export function BookmarksScreen() {
  const styles = useStyles();
  const router = useRouter();
  const insets = useScreenInsets();
  const column = useWebColumn('reading');
  const { quran, failed, retry } = useQuran();
  const kept = useQuranKept();
  const [which, setWhich] = useState<Which>('all');
  const verses = useMemo(() => (kept.data ? keptVerses(kept.data, which) : []), [kept.data, which]);
  const before = which === 'all' ? (kept.data?.places.slice(1, 1 + BEFORE) ?? []) : [];
  const broken = failed || kept.isError;
  const ready = quran && kept.data;
  const waiting = useDelayed(!ready && !broken);
  const go = (ref: VerseRef) => router.push(readHref(ref));
  return (
    <View style={styles.screen}>
      <QuranBar title="Bookmarks" onBack={() => goBackOr(QURAN_HOME)} />
      {broken ? (
        <View style={[styles.pad, column.container]}>
          <Notice
            title="Your bookmarks couldn’t load"
            icon="alert"
            actionLabel="Try again"
            onAction={() => {
              retry();
              void kept.refetch();
            }}
          >
            They are safe. Check your connection and try again.
          </Notice>
        </View>
      ) : ready ? (
        <FlatList
          testID="kept"
          data={verses}
          keyExtractor={refText}
          initialNumToRender={6}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom }, column.container]}
          ListHeaderComponent={
            <GlideRow label="Show" style={styles.chips}>
              {WHICH.map((w) => (
                <Chip key={w.value} selected={which === w.value} onChange={() => setWhich(w.value)}>
                  {w.label}
                </Chip>
              ))}
            </GlideRow>
          }
          renderItem={({ item }) => <VerseCard item={item} quran={quran} onPress={() => go(item)} />}
          ListEmptyComponent={
            <EmptyState icon={which === 'notes' ? 'edit' : 'bookmark'} title={which === 'notes' ? 'No notes yet' : 'No bookmarks yet'}>
              {which === 'notes' ? 'Press the dots beside a verse to write what it says to you. Only you can see it.' : 'Press the dots beside a verse to keep it here, or to write a note about it.'}
            </EmptyState>
          }
          ListFooterComponent={
            <View style={styles.foot}>
              {before.length ? (
                <ListGroup title="Where you were before">
                  {before.map((p) => (
                    <ListRow key={p.id} title={`${surahOf(p.surah)!.name}, verse ${p.verse}`} subtitle={`Page ${pageOf(p)} · ${shortDay(p.date, today())}`} onPress={() => go(p)} />
                  ))}
                </ListGroup>
              ) : null}
              {verses.length || before.length ? <PrivateLine>Only you can see these.</PrivateLine> : null}
            </View>
          }
        />
      ) : (
        <View style={styles.waiting}>{waiting ? <Loader label="Opening your bookmarks" /> : null}</View>
      )}
    </View>
  );
}

function VerseCard({ item, quran, onPress }: { item: Kept; quran: Quran; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable accessibilityRole="button" accessibilityHint="Opens it in the Quran" onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={styles.head}>
        <Text variant="label" style={styles.name}>
          {verseName(item)}
        </Text>
        {item.marked ? <Icon name="bookmark" size={sizes.iconSm} color="accent" label="Bookmarked" /> : null}
      </View>
      <Ayah texts={quran.texts} surah={item.surah} verse={item.verse} size={NOTE_SIZE.arabic} />
      {item.note ? (
        <View style={styles.note}>
          <Text variant="caption" color="inkMuted">
            {`Your note, ${shortDay(item.note.date, today())}`}
          </Text>
          <Text>{item.note.text}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.colors.canvas },
  pad: { padding: t.space[5] },
  waiting: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { paddingHorizontal: t.space[5], gap: t.space[3] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2], paddingTop: t.space[2], paddingBottom: t.space[1] },
  card: { gap: t.space[1], padding: t.space[4], borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md, backgroundColor: t.colors.surface },
  pressed: { backgroundColor: t.colors.surfaceSunken },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  name: { flex: 1 },
  note: { gap: t.space[1], marginTop: t.space[2], paddingTop: t.space[3], borderTopWidth: 1, borderTopColor: t.colors.line },
  foot: { gap: t.space[4], paddingTop: t.space[3] },
}));
