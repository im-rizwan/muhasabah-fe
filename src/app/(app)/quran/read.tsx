import { useLocalSearchParams } from 'expo-router';
import { verseOf } from '@/features/quran/routes';
import { ReaderScreen } from '@/features/quran/ui/ReaderScreen';
import { useVisit } from '@/features/quran/useReading';

/** The Quran at a verse (/quran/read#67:13); without one, at its beginning. */
export default function ReadRoute() {
  const { '#': hash } = useLocalSearchParams<{ '#'?: string }>();
  // One visit, however often another place is chosen in it
  const visit = useVisit();
  return <ReaderScreen key={hash ?? ''} at={verseOf(hash) ?? { surah: 1, verse: 1 }} visit={visit} />;
}
