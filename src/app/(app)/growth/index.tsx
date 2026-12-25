import { router, useFocusEffect, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback } from 'react';
import { GrowthScreen } from '@/features/growth/GrowthScreen';
import { growthSection } from '@/features/growth/sections';
import { isPlanSection } from '@/features/plan/sections';
import { useLogLink } from '@/features/shared/useLogLink';
import { dayAsked } from '@/features/shared/logDay';

/**
 * Growth: Study, Skills and Health under one set of section tabs.
 * `/growth?section=health` opens a part; `&log=sleep` (Health) or `&log=1`
 * (Study) also opens its log sheet, and `&day=2026-12-12` starts it on a past
 * day. Intentions and tasks were here before Plan had a tab of its own, so an
 * old link to them goes there.
 */
export default function Growth() {
  const params = useLocalSearchParams<{ section?: string; log?: string; day?: string }>();
  useLogLink(params.log);
  if (isPlanSection(params.section)) return <ToPlan section={params.section} log={params.log} />;
  const section = growthSection(params.section);
  const { Component } = section;
  return (
    <GrowthScreen section={section.id} onSectionChange={(s) => router.setParams({ section: s, log: undefined, day: undefined })}>
      <Component key={section.id} startLogging={params.log} startDay={dayAsked(params.day)} onStarted={() => router.setParams({ log: undefined, day: undefined })} />
    </GrowthScreen>
  );
}

/** Plan is a tab beneath this page, which goes with the old link. */
function ToPlan({ section, log }: { section: string; log?: string }) {
  useFocusEffect(useCallback(() => router.dismissTo(`/plan?section=${section}${log ? `&log=${encodeURIComponent(log)}` : ''}` as Href), [section, log]));
  return null;
}
