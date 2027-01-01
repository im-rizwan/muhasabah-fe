import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DragList, type DragRow } from '@/components/ui/DragList';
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
import { ICON_OF, nextOn, planWords, PRAYER_NAMES } from '../logic';
import { byPlace, isPrayer } from '../order';
import { placeWords } from '../order-words';
import { START_HREF } from '../routes';
import { makeStyles, space } from '@/theme';
import { KindPicture } from './RoutineMap';
import { KindTitle, useOthers } from './VersionsGroup';
import { useRoutineSheets } from './useRoutineSheets';

/**
 * Plan › Routine: the main routine, which is always on, and the others beside
 * it. Each thing is at the size and on the days they chose. Changing any of it starts from today or tomorrow; the
 * days before stay as they were.
 */
export function RoutineSection({ startLogging, onStarted }: GrowthSectionProps) {
  const styles = useStyles();
  const day = today();
  const summary = useDaySummary(day);
  const sheets = useRoutineSheets(day, summary.data);
  const others = useOthers(sheets.calendar, sheets.items);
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

  const all = [...sheets.items].sort(byPlace);
  // What is only in another routine is on that one's page
  const kept = all.filter((i) => !i.archivedAt && !i.onlyIn);
  const paused = kept.filter((i) => latestSpan(i).endDate !== null);
  const active = kept.filter((i) => latestSpan(i).endDate === null);
  const five = active.filter((i) => i.kind === 'PRAYERS');
  const words = (i: RoutineItem) => rowWords(i, day);
  const out = all.filter((i) => i.archivedAt);

  if (!kept.length && !sheets.calendar?.versions.length) {
    return (
      <>
        <Text variant="title2" accessibilityRole="header">
          Two ways to keep a routine
        </Text>
        <Kind picture="always" title="Every day" about="Your main routine, always on: a page of Quran, a walk on Mondays, a call every third day.">
          <Button variant="primary" size="lg" block onPress={() => router.push(START_HREF)}>
            Choose a routine
          </Button>
        </Kind>
        <Kind picture="beside" title="Beside it" about="Skin care, Tahajjud, exams, Ramadan. As many as you like, each until you turn it off or up to a day you choose.">
          <Button variant="secondary" size="lg" block onPress={others.plan}>
            Make another routine
          </Button>
        </Kind>
        {out.length ? <Out items={out} onBring={sheets.bringBack} /> : null}
        {sheets.sheets}
        {others.sheets}
      </>
    );
  }

  return (
    <>
      <View style={{ gap: space[2] }}>
        <KindTitle title="Main routine" about="Always on, each thing on its own days." note={active.length > 1 ? `${active.length} things` : undefined} />
        <View style={styles.rows}>
          {five.map((i) => (
            <ListRow key={i.id} icon={ICON_OF[i.kind]} title={i.name} subtitle={words(i)} onPress={() => sheets.edit(i)} />
          ))}
          {sheets.listed.length ? (
            <DragList
              label="The order of your day"
              rows={sheets.sequence.map((key): DragRow => {
                if (isPrayer(key)) return { key, name: null, render: () => <Landmark name={PRAYER_NAMES[key]} /> };
                const item = sheets.listed.find((i) => i.id === key)!;
                return { key, name: item.name, render: (moves) => <ListRow icon={ICON_OF[item.kind]} title={item.name} subtitle={words(item)} chevron={false} onPress={() => sheets.edit(item)} {...moves} /> };
              })}
              onOrder={sheets.reorder}
              whereIn={placeWords}
            />
          ) : null}
          <ListRow icon="plus" title="Add to your routine" tone="action" onPress={() => sheets.add()} divider={active.length > 0} />
        </View>
        {sheets.listed.length ? (
          <Text variant="caption" color="inkMuted" style={{ paddingHorizontal: space[1] }}>
            Drag them into the order of your day. Today follows it, every day.
          </Text>
        ) : null}
      </View>
      {others.group}
      {paused.length ? (
        <ListGroup title="Paused">
          {paused.map((i) => (
            <ListRow key={i.id} icon={ICON_OF[i.kind]} title={i.name} subtitle={planWords(i)} onPress={() => sheets.edit(i)} />
          ))}
        </ListGroup>
      ) : null}
      {out.length ? <Out items={out} onBring={sheets.bringBack} /> : null}
      {sheets.sheets}
      {others.sheets}
    </>
  );
}

/** A thing's line, with its next day when that isn't one known by heart. */
const rowWords = (item: RoutineItem, day: string) => [planWords(item), nextOn(latestSpan(item), day, item.kind)].filter(Boolean).join(' · ');

/** One of the five, between the things of the day: it stands still, and says where they are. */
function Landmark({ name }: { name: string }) {
  const styles = useStyles();
  return (
    <View style={styles.landmark}>
      <Text variant="caption" weight={600} color="inkMuted">
        {name}
      </Text>
    </View>
  );
}

function Kind({ picture, title, about, children }: { picture: 'always' | 'beside'; title: string; about: string; children: ReactNode }) {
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

const useStyles = makeStyles((t) => ({
  rows: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md, overflow: 'hidden' },
  // A band and no line of its own: the rows under it have theirs
  landmark: { flex: 1, paddingHorizontal: t.space[4], paddingVertical: t.space[1], backgroundColor: t.colors.surfaceSunken },
}));
