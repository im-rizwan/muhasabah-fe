import { useEffect } from 'react';
import { View } from 'react-native';
import type { OwnItem, OwnList } from '@/api/own';
import { CheckRow } from '@/components/ui/CheckRow';
import { IconButton } from '@/components/ui/IconButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Text } from '@/components/ui/Text';
import type { GrowthSectionProps } from '@/features/growth/sections';
import { today } from '@/features/shared/dates';
import { LoadError } from '@/features/shared/LoadError';
import { SectionSkeleton } from '@/features/shared/SectionSkeleton';
import { retryLoad, sectionLoad } from '@/features/shared/sectionLoad';
import { useDelayed } from '@/features/shared/useDelayed';
import { useDaySummary } from '@/features/today/queries';
import { makeStyles } from '@/theme';
import { activeItems, activeLists, entriesOf, iconOf, isDue, itemWords, placeLabel, rowsOn, type DueRow } from '../logic';
import { useOwnSheets, type OwnSheets } from './useOwnSheets';

/** Growth › My lists: every list the person made, to log from and to change. */
export function OwnSection({ startLogging, onStarted }: GrowthSectionProps) {
  const day = today();
  const summary = useDaySummary(day);
  const own = useOwnSheets(day, summary.data);
  const { pending, error } = sectionLoad([own.query]);
  const showSkeleton = useDelayed(pending);
  useEffect(() => {
    if (!startLogging || pending) return;
    if (startLogging === 'new') own.makeList();
    onStarted?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startLogging, pending]);

  if (error) return <LoadError what="your lists" error={error} onRetry={() => retryLoad([own.query])} />;
  if (pending) return showSkeleton ? <SectionSkeleton rows={5} /> : null;
  const lists = activeLists(own.lists);
  const away = own.lists.filter((l) => l.archivedAt);
  return (
    <>
      {lists.length ? (
        lists.map((l) => <OwnCard key={l.id} list={l} own={own} note={l.place ? `In ${placeLabel(l.place) ?? 'your lists'}` : undefined} />)
      ) : (
        <>
          <EmptyState icon="tasks" title="Keep anything you like">
            Medicines, measurements, du’as, books, calls to your parents. Make a list, put in it what you want, and log it your way.
          </EmptyState>
          <Button variant="primary" size="lg" block onPress={() => own.makeList()}>
            Make a list
          </Button>
        </>
      )}
      {lists.length ? (
        <ListGroup footer="Lists are only a record. They never change your routine, your goals or your other numbers.">
          <ListRow icon="plus" title="Make a list" tone="action" onPress={() => own.makeList()} />
        </ListGroup>
      ) : null}
      {away.length ? (
        <ListGroup title="Put away" footer="Press one to bring it back. Its days are still in Rhythm.">
          {away.map((l) => (
            <ListRow key={l.id} icon={iconOf(l)} title={l.name} onPress={() => own.bringBack(l)} accessibilityHint="Brings it back" />
          ))}
        </ListGroup>
      ) : null}
      {own.sheets}
    </>
  );
}

/** The person's lists that also stand in a part of the app, after what it has of its own, and a way to add one there. */
export function OwnHere({ place }: { place: string }) {
  const day = today();
  const summary = useDaySummary(day);
  const own = useOwnSheets(day, summary.data);
  if (!own.query.data) return null;
  return (
    <>
      {activeLists(own.lists)
        .filter((l) => l.place === place)
        .map((l) => (
          <OwnCard key={l.id} list={l} own={own} />
        ))}
      <ListGroup>
        <ListRow icon="plus" title="Add a list of your own" subtitle={place === 'health' ? 'Medicines, measurements, how you feel, anything' : undefined} tone="action" onPress={() => own.makeList(place)} />
      </ListGroup>
      {own.sheets}
    </>
  );
}

/** One list: what is in it, to log with a press. */
export function OwnCard({ list, own, note }: { list: OwnList; own: OwnSheets; note?: string }) {
  const styles = useStyles();
  const items = activeItems(list);
  return (
    <View style={styles.section}>
      <SectionTitle note={note} action={<IconButton icon="more" label={`Change ${list.name}`} onPress={() => own.editList(list)} />}>
        {list.name}
      </SectionTitle>
      <View style={styles.card} accessibilityRole="list" accessibilityLabel={list.name}>
        {items.map((item, i) => (
          <OwnRow key={item.id} row={{ list, item, logged: entriesOf(own.summary, item.id) }} own={own} divider={i > 0} />
        ))}
        <ListRow icon="plus" title={items.length ? 'Add to this list' : 'Add the first thing'} tone="action" onPress={() => own.addItem(list)} divider={items.length > 0} />
      </View>
    </View>
  );
}

/** On its days a thing has a circle to press; at any other time it opens, ready to log. */
function OwnRow({ row, own, divider, showList = false }: { row: DueRow; own: OwnSheets; divider: boolean; showList?: boolean }) {
  const styles = useStyles();
  const { list, item, logged } = row;
  const words = [showList ? list.name : null, itemWords(item, own.day, logged, today())].filter(Boolean).join(' · ');
  if (!isDue(item, own.day)) return <ListRow title={item.name} subtitle={words} trailing={<LogWord />} divider={divider} onPress={() => own.openThing(list, item)} accessibilityHint="Opens it to log" />;
  const done = logged.length >= item.perDay;
  return (
    <CheckRow
      state={done ? 'done' : 'open'}
      progress={done ? 1 : logged.length / item.perDay}
      markLabel={`${item.name}: ${done ? 'Done' : item.perDay > 1 ? `${logged.length} of ${item.perDay}` : 'Not yet'}`}
      markHint={markHint(item, logged.length)}
      onMark={() => own.toggle(row)}
      onPress={() => own.openThing(list, item)}
      pressLabel={`${item.name}, ${words}`}
      divider={divider}
    >
      <View style={styles.words}>
        <Text color={done ? 'inkMuted' : 'ink'}>{item.name}</Text>
        <Text variant="caption" color="inkMuted" tabular>
          {words}
        </Text>
      </View>
    </CheckRow>
  );
}
const markHint = (item: OwnItem, n: number) => (item.kind !== 'DONE' || (n >= item.perDay && n > 1) ? 'Opens it' : n >= item.perDay ? 'Takes it back' : 'Logs it now');

function LogWord() {
  return (
    <Text variant="label" color="accent" weight={600}>
      Log
    </Text>
  );
}

/** The lists' part of a day: what is for it, and what was logged on it. Nothing that isn't there is spoken of. */
export function OwnDay({ own, readOnly = false }: { own: OwnSheets; readOnly?: boolean }) {
  const styles = useStyles();
  const rows = rowsOn(own.lists, own.day, own.summary, !readOnly);
  if (!rows.length) return null;
  const several = new Set(rows.map((r) => r.list.id)).size > 1;
  const title = several ? 'From your lists' : rows[0]!.list.name;
  return (
    <View style={styles.section}>
      <SectionTitle>{title}</SectionTitle>
      <View style={styles.card} accessibilityRole="list" accessibilityLabel={title}>
        {rows.map((row, i) =>
          readOnly ? (
            <ListRow key={row.item.id} title={row.item.name} subtitle={[several ? row.list.name : null, itemWords(row.item, own.day, row.logged, today())].filter(Boolean).join(' · ')} divider={i > 0} />
          ) : (
            <OwnRow key={row.item.id} row={row} own={own} divider={i > 0} showList={several} />
          )
        )}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[2] },
  card: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md, overflow: 'hidden' },
  words: { flex: 1, minWidth: 0 },
}));
