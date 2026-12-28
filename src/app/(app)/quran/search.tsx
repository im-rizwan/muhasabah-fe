import { useLocalSearchParams } from 'expo-router';
import { wordsOf } from '@/features/quran/routes';
import { SearchScreen } from '@/features/quran/ui/SearchScreen';

/** Verses by their words (/quran/search#refuge). */
export default function SearchRoute() {
  const { '#': hash } = useLocalSearchParams<{ '#'?: string }>();
  return <SearchScreen first={wordsOf(hash)} />;
}
