import { router, useLocalSearchParams } from 'expo-router';
import { PlanScreen } from '@/features/plan/PlanScreen';
import { planSection } from '@/features/plan/sections';
import { useLogLink } from '@/features/shared/useLogLink';

/**
 * Plan: Routine, Tasks, Goals and Intentions under one set of section tabs.
 * `/plan?section=tasks` opens a part; `&log=task` (Tasks) or `&log=hold`
 * (Intentions) also opens its sheet.
 */
export default function Plan() {
  const params = useLocalSearchParams<{ section?: string; log?: string }>();
  useLogLink(params.log);
  const section = planSection(params.section);
  const { Component } = section;
  return (
    <PlanScreen section={section.id} onSectionChange={(s) => router.setParams({ section: s, log: undefined })}>
      <Component key={section.id} startLogging={params.log} onStarted={() => router.setParams({ log: undefined })} />
    </PlanScreen>
  );
}
