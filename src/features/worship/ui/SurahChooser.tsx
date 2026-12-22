import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { BackLink } from '@/components/layout/BackLink';
import { useScreenInsets } from '@/components/layout/screen-insets';
import { useWebColumn } from '@/components/layout/web-column';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import type { Surah } from '@/api/worship';
import { makeStyles } from '@/theme';
import { useSurahs } from '../queries';
import { searchSurahs, surahMeta } from '../quran';
import { LoadError } from '@/features/shared/LoadError';
import { retryLoad, useSectionLoad } from '@/features/shared/sectionLoad';
import { SectionSkeleton } from '@/features/shared/SectionSkeleton';
import { useDelayed } from '@/features/shared/useDelayed';
import { ariaToggle } from '@/components/web/aria';

export interface SurahChooserProps {
  current: number | null;
  onChoose: (surah: Surah) => void;
  onBack: () => void;
}

/** QR-Surah: search the 114 surahs by name or number. Names, meanings and Arabic come from /reference/surahs. */
export function SurahChooser({ current, onChoose, onBack }: SurahChooserProps) {
  const styles = useStyles();
  const insets = useScreenInsets();
  const column = useWebColumn('reading');
  const surahs = useSurahs();
  const [query, setQuery] = useState('');
  const shown = useMemo(() => searchSurahs(surahs.data ?? [], query), [surahs.data, query]);
  // Offline with no copy of the surahs on the device the query is paused, not failed: say so
  // rather than showing a skeleton until the connection returns (review-m3b note 4)
  const load = useSectionLoad([surahs]);
  const showSkeleton = useDelayed(load.pending);

  return (
    <KeyboardAwareScrollView
      keyboardShouldPersistTaps="handled"
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingTop: column.top ?? insets.top, paddingBottom: insets.bottom }, column.container]}
    >
      <View style={styles.nav}>
        <BackLink label="Log reading" onPress={onBack} inset="settings" />
      </View>
      <Text variant="title1" accessibilityRole="header">
        Choose a surah
      </Text>
      <TextField label="Search" placeholder="Name or number" value={query} onChangeText={setQuery} autoCorrect={false} autoCapitalize="none" returnKeyType="search" />
      {load.error ? (
        <LoadError what="the surahs" error={load.error} onRetry={() => retryLoad([surahs])} />
      ) : load.pending ? (
        showSkeleton ? <SectionSkeleton rows={5} /> : null
      ) : shown.length === 0 ? (
        // PROPOSED: no surah matches the search
        <Text color="inkMuted" accessibilityLiveRegion="polite">{`No surah matches “${query.trim()}”. Try a name or a number from 1 to 114.`}</Text>
      ) : (
        <View style={styles.list} accessibilityLabel="Surahs">
          {shown.map((s, i) => (
            <SurahRow key={s.number} surah={s} selected={s.number === current} divider={i < shown.length - 1} onPress={() => onChoose(s)} />
          ))}
        </View>
      )}
    </KeyboardAwareScrollView>
  );
}

function SurahRow({ surah, selected, divider, onPress }: { surah: Surah; selected: boolean; divider: boolean; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={() => {
        onPress();
      }}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      {...ariaToggle(selected)}
      accessibilityLabel={`${surah.number}, ${surah.name}. ${surahMeta(surah)}`}
      style={({ pressed }) => [styles.row, divider && styles.divider, pressed && styles.pressed]}
    >
      <View style={[styles.number, selected && styles.numberSelected]}>
        <Text variant="caption" color={selected ? 'onAccent' : 'inkMuted'} tabular>
          {String(surah.number)}
        </Text>
      </View>
      <View style={styles.text}>
        <Text variant="label">{surah.name}</Text>
        <Text variant="caption" color="inkMuted">
          {surahMeta(surah)}
        </Text>
      </View>
      {surah.arabicName ? (
        <Text variant="arabicInline" color="inkMuted" importantForAccessibility="no" accessibilityElementsHidden>
          {surah.arabicName}
        </Text>
      ) : null}
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  scroll: { flex: 1, backgroundColor: t.colors.canvas },
  content: { flexGrow: 1, paddingHorizontal: t.space[5], gap: t.space[5] },
  nav: { marginHorizontal: -t.space[2] },
  list: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md, paddingHorizontal: t.space[4] },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: 64, paddingVertical: t.space[2] },
  divider: { borderBottomWidth: 1, borderBottomColor: t.colors.line },
  pressed: { opacity: 0.7 },
  number: {
    width: 32,
    height: 32,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numberSelected: { backgroundColor: t.colors.accent },
  text: { flex: 1 },
}));
