import { useLocalSearchParams } from 'expo-router';
import { wordsOf } from '@/features/quran/routes';
import { SearchScreen } from '@/features/quran/ui/SearchScreen';
import { QuranWaysContext, WITHOUT_ACCOUNT } from '@/features/quran/ways';

/** Verses by their words, without an account (/open/search#refuge). */
export default function OpenSearch() {
  const { '#': hash } = useLocalSearchParams<{ '#'?: string }>();
  return (
    <QuranWaysContext.Provider value={WITHOUT_ACCOUNT}>
      <SearchScreen first={wordsOf(hash)} />
    </QuranWaysContext.Provider>
  );
}
