import { useQuranDraft } from '@/features/worship/quranDraft';
import { SurahChooser } from '@/features/worship/ui/SurahChooser';
import { goBackOr } from '@/features/navigation';

/** QR-Surah: Choose a surah for the Log reading form, which opens again on return. The form knows the one chosen so far; a page's address never says it. */
export default function ChooseSurah() {
  const current = useQuranDraft((s) => s.parked?.surahNumber ?? null);
  return (
    <SurahChooser
      current={current}
      onChoose={(s) => {
        useQuranDraft.getState().chooseSurah(s.number);
        goBackOr('/worship?section=quran');
      }}
      onBack={() => goBackOr('/worship?section=quran')}
    />
  );
}
