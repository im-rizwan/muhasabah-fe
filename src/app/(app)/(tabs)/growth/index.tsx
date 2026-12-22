import { router, useFocusEffect, useLocalSearchParams, useNavigation, type Href } from 'expo-router';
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

/** This tab stays mounted once left, so the old link is cleared from it first: the next press on Growth opens Growth. */
function ToPlan({ section, log }: { section: string; log?: string }) {
  const navigation = useNavigation<{ setParams: (params: Record<string, undefined>) => void }>();
  useFocusEffect(
    useCallback(() => {
      navigation.setParams({ section: undefined, log: undefined });
      // Not replace: iPhone’s own tab bar has nothing to replace in, so the link would open nothing
      router.navigate(`/plan?section=${section}${log ? `&log=${encodeURIComponent(log)}` : ''}` as Href);
    }, [navigation, section, log])
  );
  return null;
}
