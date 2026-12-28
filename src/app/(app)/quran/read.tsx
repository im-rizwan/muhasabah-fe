import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import type { VerseRef } from '@/quran/places';
import { verseOf } from '@/features/quran/routes';
import { ReaderScreen } from '@/features/quran/ui/ReaderScreen';
import { useVisit } from '@/features/quran/useReading';
import { useQuranKept } from '@/features/worship/queries';

/** The Quran at a verse (/quran/read#67:13). Without one (a page loaded again) it goes on from where they stopped, or begins. */
export default function ReadRoute() {
  const { '#': hash } = useLocalSearchParams<{ '#'?: string }>();
  // One visit, however often another place is chosen in it
  const visit = useVisit();
  const kept = useQuranKept();
  // Only the place they came with: it moves along while they read
  const [stopped, setStopped] = useState<VerseRef | null>(null);
  if (!stopped && !kept.isPending) setStopped(kept.data?.places[0] ?? { surah: 1, verse: 1 });
  const at = verseOf(hash) ?? stopped;
  return at ? <ReaderScreen key={hash ?? ''} at={at} visit={visit} /> : null;
}
