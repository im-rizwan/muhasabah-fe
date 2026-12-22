import { Redirect, router, useLocalSearchParams, type Href } from 'expo-router';
import { GrowthScreen } from '@/features/growth/GrowthScreen';
import { growthSection } from '@/features/growth/sections';
import { isPlanSection } from '@/features/plan/sections';

/**
 * Growth: Study, Skills and Health under one set of section tabs.
 * `/growth?section=health` opens a part; `&log=sleep` (Health) or `&log=1`
 * (Study) also opens its log sheet. Intentions and tasks were here before Plan
 * had a tab of its own, so an old link to them goes there.
 */
export default function Growth() {
  const params = useLocalSearchParams<{ section?: string; log?: string }>();
  if (isPlanSection(params.section)) {
    return <Redirect href={`/plan?section=${params.section}${params.log ? `&log=${encodeURIComponent(params.log)}` : ''}` as Href} />;
  }
  const section = growthSection(params.section);
  const { Component } = section;
  return (
    <GrowthScreen section={section.id} onSectionChange={(s) => router.setParams({ section: s, log: undefined })}>
      <Component key={section.id} startLogging={params.log} onStarted={() => router.setParams({ log: undefined })} />
    </GrowthScreen>
  );
}
