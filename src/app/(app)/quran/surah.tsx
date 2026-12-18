import { useLocalSearchParams } from 'expo-router';
import { useQuranDraft } from '@/features/worship/quranDraft';
import { SurahChooser } from '@/features/worship/ui/SurahChooser';
import { goBackOr } from '@/features/navigation';

/** QR-Surah: Choose a surah for the Log reading form, which opens again on return. */
export default function ChooseSurah() {
  const { current } = useLocalSearchParams<{ current?: string }>();
  return (
    <SurahChooser
      current={current ? Number(current) : null}
      onChoose={(s) => {
        useQuranDraft.getState().chooseSurah(s.number);
        goBackOr('/worship?section=quran');
      }}
      onBack={() => goBackOr('/worship?section=quran')}
    />
  );
}
