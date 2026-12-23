import { useEffect } from 'react';
import { router } from 'expo-router';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import type { GrowthSectionProps } from '@/features/growth/sections';
import { today } from '@/features/shared/dates';
import { LoadError } from '@/features/shared/LoadError';
import { SectionSkeleton } from '@/features/shared/SectionSkeleton';
import { retryLoad, sectionLoad } from '@/features/shared/sectionLoad';
import { useDelayed } from '@/features/shared/useDelayed';
import { useDaySummary } from '@/features/today/queries';
import { latestSpan } from '../credit';
import { byPart, ICON_OF, planWords } from '../logic';
import { START_HREF } from '../routes';
import { itemAs, nowWords } from '../versions';

import { VersionsGroup } from './VersionsGroup';
import { useRoutineSheets } from './useRoutineSheets';

/**
 * Plan › Routine: what the person chose to do regularly, at the size and on
 * the days they chose. Changing any of it starts from today or tomorrow; the
 * days before stay as they were.
 */
export function RoutineSection({ startLogging, onStarted }: GrowthSectionProps) {
  const day = today();
  const summary = useDaySummary(day);
  const sheets = useRoutineSheets(day, summary.data);
  const { pending, error } = sectionLoad([sheets.routine]);
  const showSkeleton = useDelayed(pending);

  useEffect(() => {
    if (!startLogging || pending) return;
    if (startLogging === 'add') sheets.add();
    onStarted?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startLogging, pending]);

  if (error) return <LoadError what="your routine" error={error} onRetry={() => retryLoad([sheets.routine])} />;
  if (pending) return showSkeleton ? <SectionSkeleton rows={5} /> : null;

  const all = [...sheets.items].sort(byPart);
  // A thing kept to one version shows here only while that is on, and on the version's own page
  const kept = all.filter((i) => !i.archivedAt && (!i.onlyIn || i.onlyIn === sheets.onNow?.version.id));
  const paused = kept.filter((i) => !i.onlyIn && latestSpan(i).endDate !== null);
  const now = kept.filter((i) => i.onlyIn || latestSpan(i).endDate === null);
  const on = sheets.onNow?.version;
  const leftOut = on ? now.filter((i) => itemAs(on, i.id) === 'OUT') : [];
  const active = now.filter((i) => !leftOut.includes(i));
  const out = all.filter((i) => i.archivedAt);

  if (!kept.length) {
    return (
      <>
        <EmptyState icon="today" title="Start small">
          Choose one to three things to do most days. They wait for you on Today, and you can grow them when they’ve settled in.
        </EmptyState>
        <Button variant="primary" size="lg" block onPress={() => router.push(START_HREF)}>
          Choose a routine
        </Button>
        {out.length ? <Out items={out} onBring={sheets.bringBack} /> : null}
        {sheets.sheets}
      </>
    );
  }

  return (
    <>
      <ListGroup title={on ? `Your routine, in ${on.name}` : 'In your routine'} footer="Everything here shows on Today, on its days.">
        {[
          ...active.map((i) => <ListRow key={i.id} icon={ICON_OF[i.kind]} title={i.name} subtitle={on ? nowWords(i, day) : planWords(i)} onPress={() => sheets.edit(i)} />),
          <ListRow key="add" icon="plus" title="Add to your routine" tone="action" onPress={() => sheets.add()} />,
        ]}
      </ListGroup>
      {on && leftOut.length ? (
        <ListGroup title={`Left out of ${on.name}`}>
          {leftOut.map((i) => (
            <ListRow key={i.id} icon={ICON_OF[i.kind]} title={i.name} subtitle={`Your usual: ${planWords(i)}`} onPress={() => sheets.edit(i)} />
          ))}
        </ListGroup>
      ) : null}
      {sheets.calendar ? <VersionsGroup calendar={sheets.calendar} /> : null}
      {paused.length ? (
        <ListGroup title="Paused">
          {paused.map((i) => (
            <ListRow key={i.id} icon={ICON_OF[i.kind]} title={i.name} subtitle={planWords(i)} onPress={() => sheets.edit(i)} />
          ))}
        </ListGroup>
      ) : null}
      {out.length ? <Out items={out} onBring={sheets.bringBack} /> : null}
      {sheets.sheets}
    </>
  );
}

function Out({ items, onBring }: { items: ReturnType<typeof useRoutineSheets>['items']; onBring: ReturnType<typeof useRoutineSheets>['bringBack'] }) {
  return (
    <ListGroup title="Before" footer="Press one to bring it back at the size it had. Its days are still in Rhythm.">
      {items.map((i) => (
        <ListRow key={i.id} icon={ICON_OF[i.kind]} title={i.name} subtitle={planWords(i)} onPress={() => onBring(i)} accessibilityHint="Brings it back" />
      ))}
    </ListGroup>
  );
}
