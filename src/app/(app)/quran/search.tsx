import { useLocalSearchParams } from 'expo-router';
import { SearchScreen } from '@/features/quran/ui/SearchScreen';

/** Verses by their words (/quran/search?q=refuge). */
export default function SearchRoute() {
  const { q } = useLocalSearchParams<{ q?: string }>();
  return <SearchScreen first={q ?? ''} />;
}
