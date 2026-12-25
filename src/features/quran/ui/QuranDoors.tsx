import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { isHovered, usePressFade } from '@/components/web/hover';
import { useQuranKept } from '@/features/worship/queries';
import { surah as surahOf } from '@/ledger/catalogue';
import { indexOf } from '@/quran/places';
import { makeStyles } from '@/theme';
import { BOOKMARKS_HREF, CHOOSE_HREF, readHref, SEARCH_HREF } from '../routes';
import { placeWords } from '../units';

const TILES = [
  { icon: 'quran', label: 'Surahs', href: CHOOSE_HREF },
  { icon: 'bookmark', label: 'Bookmarks', href: BOOKMARKS_HREF },
  { icon: 'search', label: 'Search', href: SEARCH_HREF },
] as const satisfies { icon: IconName; label: string; href: string }[];
// Three abreast on a phone: past this "Bookmarks" would break inside the word
const TILE_MAX_SCALE = 1.4;

/** The ways into the Quran, at the top of Worship › Quran (picture 02): the place first, then everything else. */
export function QuranDoors() {
  const styles = useStyles();
  const fade = usePressFade();
  const kept = useQuranKept();
  const place = kept.data?.places[0];
  const at = place ?? { surah: 1, verse: 1 };
  const surah = surahOf(at.surah)!;
  // Where they were is a moment away on the device: nothing is said before it is known
  const known = kept.data !== undefined || kept.isError;
  return (
    <>
      <Card style={[styles.card, !known && styles.unknown]}>
        <View style={styles.head}>
          <View style={styles.words}>
            <Text variant="caption" color="inkMuted">
              {place ? 'Where you stopped' : 'The whole Quran, to read here'}
            </Text>
            <Text variant="title2" accessibilityRole="header">
              {place ? `${surah.name}, verse ${place.verse}` : surah.name}
            </Text>
            <Text variant="caption" color="inkMuted" tabular>
              {placeWords(indexOf(at))}
            </Text>
          </View>
          <Text variant="arabicVerse" importantForAccessibility="no" accessibilityElementsHidden aria-hidden>
            {surah.arabicName}
          </Text>
        </View>
        <Button variant="primary" size="lg" block disabled={!known} onPress={() => router.push(readHref(at))}>
          {place ? 'Carry on reading' : 'Start reading'}
        </Button>
      </Card>
      <View style={styles.tiles}>
        {TILES.map((t) => (
          <Pressable key={t.label} accessibilityRole="button" accessibilityLabel={t.label} onPress={() => router.push(t.href)} style={(state) => [styles.tile, fade, (state.pressed || isHovered(state)) && styles.pressed]}>
            <Icon name={t.icon} color="accent" />
            <Text variant="label" maxFontSizeMultiplier={TILE_MAX_SCALE}>
              {t.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  card: { padding: t.space[5] },
  unknown: { opacity: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  words: { flex: 1, gap: t.space[1] },
  tiles: { flexDirection: 'row', gap: t.space[3] },
  tile: {
    flex: 1,
    minHeight: 76,
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space[2],
    paddingVertical: t.space[3],
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.line,
    borderRadius: t.radius.md,
  },
  pressed: { backgroundColor: t.colors.surfaceSunken },
}));
