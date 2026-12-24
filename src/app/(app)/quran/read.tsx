import { useLocalSearchParams } from 'expo-router';
import { ReaderScreen } from '@/features/quran/ui/ReaderScreen';

/** The Quran at a verse (/quran/read?surah=67&verse=13). `n` changes when the same verse is chosen again. */
export default function ReadRoute() {
  const { surah, verse, n } = useLocalSearchParams<{ surah?: string; verse?: string; n?: string }>();
  const at = { surah: Number(surah ?? 1), verse: Number(verse ?? 1) };
  return <ReaderScreen key={`${at.surah}:${at.verse} ${n ?? ''}`} at={at} />;
}
