import { useRouter, type Href } from 'expo-router';
import { Pressable, useWindowDimensions, View } from 'react-native';
import type { QuranPlace } from '@/api/worship';
import { Button } from '@/components/ui/Button';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Text } from '@/components/ui/Text';
import { isHovered, usePressFade } from '@/components/web/hover';
import { BOOKMARKS_HREF, CHOOSE_HREF, readHref } from '@/features/quran/routes';
import type { Day } from '@/features/shared/dates';
import { surah as surahOf } from '@/ledger/catalogue';
import { fontFace, makeStyles } from '@/theme';
import { FoldedRows } from './FoldedRows';
import type { PartOfToday } from './parts';
import { LOG_ROUTES } from './routes';

const SHOWN = 3;
/** From this text size on, the words stand over the button and the three ways under each other. */
const BESIDE_UP_TO = 1.4;

const WAYS: { label: string; href: Href }[] = [
  { label: 'Surahs', href: CHOOSE_HREF },
  { label: 'Bookmarks', href: BOOKMARKS_HREF },
  { label: 'Log reading', href: LOG_ROUTES.quran },
];

export interface QuranTodayProps {
  /** Where they stopped; undefined for someone who hasn't read here. */
  place: QuranPlace | undefined;
  part: PartOfToday;
  /** Verses logged today. */
  verses: number;
  ready: boolean;
  day: Day;
}

/** The Quran's own place on Today: on from where they stopped, what they set out to read, and the three ways to the rest. */
export function QuranToday({ place, part, verses, ready, day }: QuranTodayProps) {
  const styles = useStyles();
  const router = useRouter();
  const fade = usePressFade();
  const large = useWindowDimensions().fontScale > BESIDE_UP_TO;
  const surah = place ? surahOf(place.surah) : undefined;
  const read = verses ? `${verses} ${verses === 1 ? 'verse' : 'verses'} today` : null;
  const words = place ? [`You stopped at verse ${place.verse}`, read].filter(Boolean).join(' · ') : (read ?? 'Your place is kept, so you can carry on any time.');
  return (
    <View style={styles.section} testID="quran-today">
      <SectionTitle>Quran</SectionTitle>
      <View style={styles.card}>
        <View style={[styles.head, large && styles.under]}>
          <View style={large ? undefined : styles.words}>
            <View style={styles.name}>
              <Text style={styles.title}>{surah ? surah.name : 'Read the Quran here'}</Text>
              {surah ? (
                <Text variant="arabicInline" color="inkMuted">
                  {surah.arabicName}
                </Text>
              ) : null}
            </View>
            <Text variant="caption" color="inkMuted" tabular>
              {words}
            </Text>
          </View>
          <Button
            variant="primary"
            size="md"
            block={large}
            accessibilityLabel={surah ? `Read on, ${surah.name}, verse ${place!.verse}` : undefined}
            onPress={() => router.push(place ? readHref(place) : '/quran/read')}
          >
            {place ? 'Read on' : 'Start reading'}
          </Button>
        </View>
        <FoldedRows items={part.items} show={SHOWN} ready={ready} day={day} label="What you set out to read" under />
        <View style={[styles.ways, large && styles.under]}>
          {WAYS.map((w, i) => (
            <Pressable
              key={w.label}
              accessibilityRole="button"
              accessibilityLabel={w.label}
              onPress={() => router.push(w.href)}
              style={(s) => [styles.way, large ? i > 0 && styles.below : styles.third, !large && i > 0 && styles.beside, fade, (s.pressed || isHovered(s)) && styles.pressed]}
            >
              <Text variant="label" color="accent" align="center">
                {w.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[2] },
  card: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], padding: t.space[4] },
  under: { flexDirection: 'column', alignItems: 'stretch' },
  words: { flex: 1, minWidth: 0 },
  title: { fontFamily: fontFace('serif', 500), fontSize: 20, lineHeight: 28 },
  name: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: t.space[2] },
  ways: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: t.colors.line },
  way: { minHeight: t.size.targetMin, justifyContent: 'center', paddingVertical: t.space[2], paddingHorizontal: t.space[1] },
  third: { flex: 1, minWidth: 0 },
  beside: { borderLeftWidth: 1, borderLeftColor: t.colors.line },
  below: { borderTopWidth: 1, borderTopColor: t.colors.line },
  pressed: { backgroundColor: t.colors.surfaceSunken },
}));
