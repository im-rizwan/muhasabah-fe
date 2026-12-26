import { ChooseScreen } from '@/features/quran/ui/ChooseScreen';
import { QuranWaysContext, WITHOUT_ACCOUNT } from '@/features/quran/ways';

/** The Quran without an account (/open/quran): where to read. */
export default function OpenQuran() {
  return (
    <QuranWaysContext.Provider value={WITHOUT_ACCOUNT}>
      <ChooseScreen />
    </QuranWaysContext.Provider>
  );
}
