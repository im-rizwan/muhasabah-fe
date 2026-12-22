import { useEffect, useMemo } from 'react';
import { router } from 'expo-router';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import type { GrowthSectionProps } from '../../sections';
import { today } from '@/features/shared/dates';
import { LoadError } from '@/features/shared/LoadError';
import { SectionSkeleton } from '@/features/shared/SectionSkeleton';
import { retryLoad, sectionLoad } from '@/features/shared/sectionLoad';
import { useDelayed } from '@/features/shared/useDelayed';
import { holdSpanLabel, tasksCount } from '../logic';
import { useHoldsOn, useIntentions } from '../queries';
import { ALL_INTENTIONS_HREF, usePlan } from './usePlan';

/** The `log` value this section takes: `/growth?section=intentions&log=hold`. */
export type IntentionsStart = 'hold';

/**
 * Growth › Intentions (IN-Intentions, IN-Empty, IN-Loading, IN-Offline):
 * what they're holding now, and the way to every intention. Everyday tasks
 * have a section of their own (Tasks). Writes work offline through the outbox.
 */
export function IntentionsSection({ startLogging, onStarted }: GrowthSectionProps) {
  const day = today();
  const intentions = useIntentions();
  const holding = useHoldsOn(day);
  const plan = usePlan();

  const loads = [intentions, holding];
  const { pending, error: loadError } = sectionLoad(loads);
  const showSkeleton = useDelayed(pending);

  const active = useMemo(() => (intentions.data ?? []).filter((i) => !i.archivedAt), [intentions.data]);
  const held = holding.data ?? [];

  useEffect(() => {
    if (!startLogging || pending) return;
    if (startLogging === 'hold') plan.startHold();
    else return;
    onStarted?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startLogging, pending]);

  const holdButton = (
    <Button variant="secondary" size="lg" icon="intention" block onPress={() => plan.startHold()}>
      Hold an intention
    </Button>
  );

  if (loadError) {
    // Offline on a cold start (or a failed load): an intention can still be held; it syncs when the connection is back
    return (
      <>
        <LoadError what="your intentions" error={loadError} onRetry={() => retryLoad(loads)} />
        {active.length ? holdButton : null}
        {plan.sheets}
      </>
    );
  }
  if (pending) return showSkeleton ? <SectionSkeleton button rows={5} /> : null;

  if (active.length === 0 && held.length === 0) {
    return (
      <>
        <EmptyState icon="intention" title="Start with an intention">
          Actions are judged by their intentions. Write one in your own words and hold it for a while. Any task can be done for it.
        </EmptyState>
        <Button variant="primary" size="lg" icon="plus" block onPress={plan.newIntention}>
          Write an intention
        </Button>
        {plan.sheets}
      </>
    );
  }

  return (
    <>
      <ListGroup title="Holding now">
        {[
          ...held.map((h) => {
            const use = plan.uses.get(h.intentionId);
            const name = active.find((i) => i.id === h.intentionId)?.name ?? intentions.data?.find((i) => i.id === h.intentionId)?.name ?? h.intention?.name ?? '';
            const span = holdSpanLabel(h);
            return (
              <ListRow
                key={h.id}
                icon="intention"
                title={name}
                // The task count waits for every hold (it is usageCount less the holds), as on All your intentions
                subtitle={plan.usesKnown && use?.tasks ? `${span} · ${tasksCount(use.tasks)}` : span}
                onPress={() => plan.openHold(h)}
              />
            );
          }),
          <ListRow key="add" icon="plus" title="Hold an intention" tone="action" onPress={() => plan.startHold()} />,
        ]}
      </ListGroup>
      <ListGroup>
        <ListRow icon="intention" title="All your intentions" value={String(active.length)} onPress={() => router.push(ALL_INTENTIONS_HREF)} />
      </ListGroup>
      {plan.sheets}
    </>
  );
}
