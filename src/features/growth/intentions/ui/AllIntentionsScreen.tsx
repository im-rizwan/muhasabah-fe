import { useMemo } from 'react';
import { View } from 'react-native';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { goBackOr } from '@/features/navigation';
import { makeStyles } from '@/theme';
import { PrivateLine } from '@/features/shared/FormParts';
import { LoadError } from '@/features/shared/LoadError';
import { SectionSkeleton } from '@/features/shared/SectionSkeleton';
import { retryLoad, sectionLoad } from '@/features/shared/sectionLoad';
import { useDelayed } from '@/features/shared/useDelayed';
import { intentionSubtitle } from '../logic';
import { useEveryHold, useIntentions } from '../queries';
import { usePlan } from './usePlan';
import { TAP } from '@/utils/pointer';

export const GROWTH_INTENTIONS = '/growth?section=intentions' as const;
const BODY = 'Written in your own words. Hold one for a day, a week or longer, and link tasks to it.';

/**
 * IN-All-intentions (/growth/intentions): every intention, how often it was
 * held and how many tasks it has. Tap one to reword it, remove it, or archive
 * it when it's in use (IN-Intention-cant-remove). PROPOSED: archived ones
 * show under Archived, where they can be brought back.
 */
export function AllIntentionsScreen() {
  const styles = useStyles();
  const intentions = useIntentions();
  const holds = useEveryHold();
  const plan = usePlan();
  const back = () => goBackOr(GROWTH_INTENTIONS);

  const loads = [intentions, holds];
  const { pending, error: loadError } = sectionLoad(loads);
  const showSkeleton = useDelayed(pending);

  const active = useMemo(() => (intentions.data ?? []).filter((i) => !i.archivedAt), [intentions.data]);
  const archived = useMemo(() => (intentions.data ?? []).filter((i) => i.archivedAt), [intentions.data]);

  const writeButton = (
    <Button variant="secondary" size="lg" icon="plus" block onPress={plan.newIntention}>
      Write a new one
    </Button>
  );

  if (loadError && !intentions.data) {
    return (
      <SettingsScreen backLabel="Intentions" onBack={back} title="Your intentions">
        <LoadError what="your intentions" error={loadError} onRetry={() => retryLoad(loads)} />
        {writeButton}
        {plan.sheets}
      </SettingsScreen>
    );
  }
  if (pending && !intentions.data) {
    return (
      <SettingsScreen backLabel="Intentions" onBack={back} title="Your intentions" body={BODY}>
        {showSkeleton ? <SectionSkeleton rows={4} /> : null}
      </SettingsScreen>
    );
  }

  return (
    <SettingsScreen backLabel="Intentions" onBack={back} title="Your intentions" body={BODY}>
      {active.length ? (
        <View style={styles.block}>
          <ListGroup title="Your intentions" footer={`${TAP} one to reword it or remove it`}>
            {active.map((i) => (
              <ListRow key={i.id} icon="intention" title={i.name} subtitle={holds.data ? intentionSubtitle(plan.uses.get(i.id)) : undefined} chevron onPress={() => plan.openIntention(i)} />
            ))}
          </ListGroup>
        </View>
      ) : (
        <EmptyState icon="intention" title="No intentions yet">
          Write one in your own words, then hold it for a while and link the tasks it leads to.
        </EmptyState>
      )}
      {writeButton}
      {archived.length ? (
        <View style={styles.block}>
          <ListGroup title="Archived" footer={`Kept on the tasks and holds that have them. ${TAP} one to bring it back.`}>
            {archived.map((i) => (
              <ListRow key={i.id} icon="intention" title={i.name} subtitle={holds.data ? intentionSubtitle(plan.uses.get(i.id)) : undefined} chevron onPress={() => plan.openIntention(i)} />
            ))}
          </ListGroup>
        </View>
      ) : null}
      <PrivateLine />
      {plan.sheets}
    </SettingsScreen>
  );
}

const useStyles = makeStyles(() => ({
  block: { alignSelf: 'stretch' },
}));
