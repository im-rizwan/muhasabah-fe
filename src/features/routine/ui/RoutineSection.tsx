import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Text } from '@/components/ui/Text';
import type { RoutineItem } from '@/api/routine';
import type { GrowthSectionProps } from '@/features/growth/sections';
import { today } from '@/features/shared/dates';
import { LoadError } from '@/features/shared/LoadError';
import { SectionSkeleton } from '@/features/shared/SectionSkeleton';
import { retryLoad, sectionLoad } from '@/features/shared/sectionLoad';
import { useDelayed } from '@/features/shared/useDelayed';
import { useDaySummary } from '@/features/today/queries';
import { latestSpan } from '../credit';
import { byPart, ICON_OF, nextOn, planWords } from '../logic';
import { START_HREF } from '../routes';
import { itemAs, nowWords } from '../versions';
import { space } from '@/theme';
import { KindPicture, RoutineMap } from './RoutineMap';
import { KindTitle, useForAWhile } from './VersionsGroup';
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
  const forAWhile = useForAWhile(sheets.calendar);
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

  if (!kept.length && !sheets.calendar?.versions.length) {
    return (
      <>
        <Text variant="title2" accessibilityRole="header">
          Two ways to keep a routine
        </Text>
        <Kind picture="always" title="Every day" about="What you always do, each on its own days: a page of Quran, a walk on Mondays, a call every third day.">
          <Button variant="primary" size="lg" block onPress={() => router.push(START_HREF)}>
            Choose a routine
          </Button>
        </Kind>
        <Kind picture="while" title="For a while" about="Ramadan, a trip, exams. It takes over on the days you choose, and then your everyday routine is back by itself.">
          <Button variant="secondary" size="lg" block onPress={forAWhile.plan}>
            Plan something for a while
          </Button>
        </Kind>
        {out.length ? <Out items={out} onBring={sheets.bringBack} /> : null}
        {sheets.sheets}
        {forAWhile.sheets}
      </>
    );
  }

  return (
    <>
      <RoutineMap calendar={sheets.calendar} today={day} />
      <View style={{ gap: space[2] }}>
        <KindTitle title={on ? `Every day, as ${on.name} has it` : 'Every day'} about={on ? 'The sizes and days it has while this is on.' : 'What you always do, each on its own days.'} note={active.length > 1 ? `${active.length} things` : undefined} />
        <ListGroup>
          {[
            ...active.map((i) => <ListRow key={i.id} icon={ICON_OF[i.kind]} title={i.name} subtitle={on ? nowWords(i, day) : rowWords(i, day)} onPress={() => sheets.edit(i)} />),
            <ListRow key="add" icon="plus" title="Add to your routine" tone="action" onPress={() => sheets.add()} />,
          ]}
        </ListGroup>
      </View>
      {on && leftOut.length ? (
        <ListGroup title={`Left out of ${on.name}`}>
          {leftOut.map((i) => (
            <ListRow key={i.id} icon={ICON_OF[i.kind]} title={i.name} subtitle={`Your usual: ${planWords(i)}`} onPress={() => sheets.edit(i)} />
          ))}
        </ListGroup>
      ) : null}
      {forAWhile.group}
      {paused.length ? (
        <ListGroup title="Paused">
          {paused.map((i) => (
            <ListRow key={i.id} icon={ICON_OF[i.kind]} title={i.name} subtitle={planWords(i)} onPress={() => sheets.edit(i)} />
          ))}
        </ListGroup>
      ) : null}
      {out.length ? <Out items={out} onBring={sheets.bringBack} /> : null}
      {sheets.sheets}
      {forAWhile.sheets}
    </>
  );
}

/** A thing's line, with its next day when that isn't one known by heart. */
<<<<<<< HEAD
const rowWords = (item: RoutineItem, day: string) => [planWords(item), nextOn(latestSpan(item), day)].filter(Boolean).join(' · ');
=======
const rowWords = (item: RoutineItem, day: string) => [planWords(item), nextOn(latestSpan(item), day, item.kind)].filter(Boolean).join(' · ');
>>>>>>> feat/own-lists

function Kind({ picture, title, about, children }: { picture: 'always' | 'while'; title: string; about: string; children: ReactNode }) {
  return (
    <Card style={{ gap: space[3] }}>
      <KindPicture kind={picture} />
      <View style={{ gap: space[1] }}>
        <Text variant="headline" accessibilityRole="header">
          {title}
        </Text>
        <Text color="inkMuted">{about}</Text>
      </View>
      {children}
    </Card>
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
