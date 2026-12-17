import { router, useLocalSearchParams } from 'expo-router';
import { GrowthScreen } from '@/features/growth/GrowthScreen';
import { growthSection } from '@/features/growth/sections';

/**
 * Growth: Study, Skills, Health and Intentions under one set of section tabs.
 * `/growth?section=health` opens a part; `&log=sleep` (Health) or `&log=1`
 * (Study) also opens its log sheet.
 */
export default function Growth() {
  const params = useLocalSearchParams<{ section?: string; log?: string }>();
  const section = growthSection(params.section);
  const { Component } = section;
  return (
    <GrowthScreen section={section.id} onSectionChange={(s) => router.setParams({ section: s, log: undefined })}>
      <Component key={section.id} startLogging={params.log} onStarted={() => router.setParams({ log: undefined })} />
    </GrowthScreen>
  );
}
