import { useMemo, useRef } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { CheckRow } from '@/components/ui/CheckRow';
import { ListRow } from '@/components/ui/ListGroup';
import type { IconName } from '@/components/ui/Icon';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Text } from '@/components/ui/Text';
import { WeekPieces } from '@/components/ui/WeekPieces';
import type { DaySummary } from '@/api/tracking-summary';
import type { Day } from '@/features/shared/dates';
import { makeStyles } from '@/theme';
import { weekStart } from '@/features/rhythm/dates';
import { today as todayOf } from '@/features/shared/dates';
import { doneOf, isSimple, PART_WORDS, progressWords, routineOn, weekWords, type DayItem } from '../logic';
import type { RoutineSheets } from './useRoutineSheets';

export interface RoutineListProps {
  day: Day;
  summary: DaySummary | undefined;
  sheets: RoutineSheets;
  title?: string;
  /** What is different about today: a version that is on, or excused days. Opens its page. */
  about?: { icon: IconName; title: string; subtitle: string; onPress: () => void } | null;
  /** A last row that adds to the routine. */
  canAdd?: boolean;
  /** Where they were reading in the Quran here. Until it is done for the day, a press on the words of a Quran habit goes on from there. */
  reading?: { words: string; onPress: () => void } | null;
}

/**
 * The routine for a day, to tick off where you see it: press the circle and
 * it's done, press the words to count it or tick its list. Rows keep the place
 * they had, so nothing moves under a finger.
 */
export function RoutineList({ day, summary, sheets, title = 'Your routine', about, canAdd = false, reading }: RoutineListProps) {
  const styles = useStyles();
  const rows = useMemo(() => routineOn(sheets.items, day, summary), [sheets.items, day, summary]);
  const { done, of } = doneOf(rows);
  const allDone = of > 0 && done === of;
  // Only what was finished while it was on screen is worth a word; one already done says nothing new
  const wasOpen = useRef(false);
  if (of > 0 && !allDone) wasOpen.current = true;

  if (!rows.length && !canAdd) return null;
  const thisWeek = weekStart(day) === weekStart(todayOf());
  return (
    <View style={styles.section}>
      <SectionTitle note={of === 0 ? undefined : allDone ? 'All done' : `${done} of ${of} done`}>{title}</SectionTitle>
      <View style={styles.card} accessibilityRole="list" accessibilityLabel={title}>
        {about ? <ListRow icon={about.icon} title={about.title} subtitle={about.subtitle} chevron onPress={about.onPress} /> : null}
        {rows.map((row, i) => {
          const goesOn = reading && row.item.kind === 'QURAN' && !row.credit.kept ? reading : null;
          return <RoutineRow key={row.item.id} row={row} thisWeek={thisWeek} divider={i > 0 || !!about} next={goesOn?.words} onMark={() => sheets.toggle(row)} onPress={goesOn?.onPress ?? (() => sheets.openDay(row.item))} />;
        })}
        {canAdd ? <ListRow icon="plus" title={rows.length ? 'Add to your routine' : 'Add something small'} tone="action" onPress={() => sheets.add()} divider={rows.length > 0 || !!about} /> : null}
      </View>
      {allDone && wasOpen.current ? (
        <Text variant="caption" color="accentInk" style={styles.words} accessibilityLiveRegion="polite">
          That’s everything you set out to do. May Allah accept it.
        </Text>
      ) : null}
    </View>
  );
}

/** Past this text size the week's pieces go under the words. */
const BESIDE_UP_TO = 1.4;

function RoutineRow({ row: { item, credit }, thisWeek, divider, next, onMark, onPress }: { row: DayItem; thisWeek: boolean; divider: boolean; /** What a press on it goes on with, in place of when it is asked. */ next?: string; onMark: () => void; onPress: () => void }) {
  const styles = useStyles();
  const { fontScale } = useWindowDimensions();
  const { span, amount, target, kept } = credit;
  const progress = progressWords(credit);
  // The week is drawn, and said whole to a screen reader
  const week = weekWords(credit, thisWeek);
  const under = fontScale > BESIDE_UP_TO;
  const pieces = week && credit.week ? <WeekPieces {...credit.week} label={thisWeek ? 'this week' : 'that week'} under={under} /> : null;
  const part = next ?? (item.part === 'ANY' ? null : PART_WORDS[item.part]);
  const about = [progress, part].filter(Boolean).join(' · ');
  const said = isSimple(span) ? (kept ? 'Done' : 'Not yet') : kept ? `Done, ${progress}` : amount > 0 ? progress! : `Not yet, ${progress}`;
  return (
    <CheckRow
      state={kept ? 'done' : 'open'}
      progress={kept ? 1 : amount / target}
      markLabel={`${item.name}: ${said}`}
      markHint={kept ? 'Takes it back' : 'Marks it done'}
      onMark={onMark}
      onPress={onPress}
      pressLabel={[item.name, [progress, week, part].filter(Boolean).join(' · ') || null].filter(Boolean).join(', ')}
      divider={divider}
    >
      <View style={styles.rowWords}>
        <Text color={kept ? 'inkMuted' : 'ink'}>{item.name}</Text>
        {about ? (
          <Text variant="caption" color="inkMuted" tabular>
            {about}
          </Text>
        ) : null}
        {pieces && under ? <View style={styles.pieces}>{pieces}</View> : null}
      </View>
      {under ? null : pieces}
    </CheckRow>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[2] },
  card: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md, overflow: 'hidden' },
  rowWords: { flex: 1, minWidth: 0 },
  pieces: { alignSelf: 'flex-start', paddingTop: t.space[1] },
  words: { paddingHorizontal: t.space[1] },
}));
