import { router, useLocalSearchParams } from 'expo-router';
import { ActsSection } from '@/features/worship/ui/ActsSection';
import { DhikrSection } from '@/features/worship/ui/DhikrSection';
import { QuranSection } from '@/features/worship/ui/QuranSection';
import { SalahSection } from '@/features/worship/ui/SalahSection';
import { isWorshipSection, WorshipScreen, type WorshipSection } from '@/features/worship/ui/WorshipScreen';

/**
 * Worship: Salah, Quran, Dhikr, Fasts and Giving under one set of section tabs.
 * `/worship?section=quran` opens a part; `&log=1` also opens its log sheet (all but Dhikr, whose counter is on the page).
 */
export default function Worship() {
  const params = useLocalSearchParams<{ section?: string; log?: string }>();
  const section: WorshipSection = isWorshipSection(params.section) ? params.section : 'salah';
  const startLogging = params.log === '1';
  const clearLog = () => router.setParams({ log: undefined });

  return (
    <WorshipScreen section={section} onSectionChange={(s) => router.setParams({ section: s, log: undefined })} gap={section === 'dhikr' ? 5 : 6}>
      {section === 'salah' ? <SalahSection startLogging={startLogging} onStarted={clearLog} /> : null}
      {section === 'quran' ? <QuranSection startLogging={startLogging} onStarted={clearLog} /> : null}
      {section === 'dhikr' ? <DhikrSection /> : null}
      {section === 'fasting' ? <ActsSection key="fasting" kind="fasting" startLogging={startLogging} onStarted={clearLog} /> : null}
      {section === 'giving' ? <ActsSection key="charity" kind="charity" startLogging={startLogging} onStarted={clearLog} /> : null}
    </WorshipScreen>
  );
}
