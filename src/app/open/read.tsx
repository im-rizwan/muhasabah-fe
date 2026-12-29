import { useLocalSearchParams } from 'expo-router';
import { verseOf } from '@/features/quran/routes';
import { ReaderScreen } from '@/features/quran/ui/ReaderScreen';
import { useVisit } from '@/features/quran/useReading';
import { QuranWaysContext, WITHOUT_ACCOUNT } from '@/features/quran/ways';

/** Reading without an account (/open/read#67:13). It begins at the verse in its address, or at the first; no place is kept. */
export default function OpenRead() {
  const { '#': hash } = useLocalSearchParams<{ '#'?: string }>();
  const visit = useVisit(false);
  return (
    <QuranWaysContext.Provider value={WITHOUT_ACCOUNT}>
      <ReaderScreen key={hash ?? ''} at={verseOf(hash) ?? { surah: 1, verse: 1 }} visit={visit} />
    </QuranWaysContext.Provider>
  );
}
