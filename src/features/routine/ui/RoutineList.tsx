import { useMemo, useRef } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { CheckRow } from '@/components/ui/CheckRow';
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
}

/**
 * The whole routine of a day looked back on, to tick off where you see it:
 * press the circle and it's done, press the words to count it or tick its
 * list. Rows keep the place they had, so nothing moves under a finger. Today
 * shares the same rows out over its parts (features/today/parts.tsx).
 */
export function RoutineList({ day, summary, sheets, title = 'Your routine' }: RoutineListProps) {
  const styles = useStyles();
  const rows = useMemo(() => routineOn(sheets.items, day, summary), [sheets.items, day, summary]);
  const { done, of } = doneOf(rows);
  const allDone = of > 0 && done === of;
  // Only what was finished while it was on screen is worth a word; one already done says nothing new
  const wasOpen = useRef(false);
  if (of > 0 && !allDone) wasOpen.current = true;

  if (!rows.length) return null;
  const thisWeek = weekStart(day) === weekStart(todayOf());
  return (
    <View style={styles.section}>
      <SectionTitle note={of === 0 ? undefined : allDone ? 'All done' : `${done} of ${of} done`}>{title}</SectionTitle>
      <View style={styles.card} accessibilityRole="list" accessibilityLabel={title}>
        {rows.map((row, i) => (
          <RoutineRow key={row.item.id} row={row} from={sheets.calendar?.versions.find((v) => v.id === row.credit.span.versionId)?.name} thisWeek={thisWeek} divider={i > 0} onMark={() => sheets.toggle(row)} onPress={() => sheets.openDay(row.item)} />
        ))}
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

/** One thing of the routine for a day. */
export function RoutineRow({ row: { item, credit }, from, thisWeek, divider, onMark, onPress }: { row: DayItem; /** The routine beside the main one that asks it at this size. */ from?: string; thisWeek: boolean; divider: boolean; onMark: () => void; onPress: () => void }) {
  const styles = useStyles();
  const { fontScale } = useWindowDimensions();
  const { span, amount, target, kept } = credit;
  const progress = progressWords(credit);
  // The week is drawn, and said whole to a screen reader
  const week = weekWords(credit, thisWeek);
  const under = fontScale > BESIDE_UP_TO;
  const pieces = week && credit.week ? <WeekPieces {...credit.week} label={thisWeek ? 'this week' : 'that week'} under={under} /> : null;
  const part = item.part === 'ANY' ? null : PART_WORDS[item.part];
  const about = [progress, part, from].filter(Boolean).join(' · ');
  const said = isSimple(span) ? (kept ? 'Done' : 'Not yet') : kept ? `Done, ${progress}` : amount > 0 ? progress! : `Not yet, ${progress}`;
  return (
    <CheckRow
      state={kept ? 'done' : 'open'}
      progress={kept ? 1 : amount / target}
      markLabel={`${item.name}: ${said}`}
      markHint={kept ? 'Takes it back' : 'Marks it done'}
      onMark={onMark}
      onPress={onPress}
      pressLabel={[item.name, [progress, week, part, from].filter(Boolean).join(' · ') || null].filter(Boolean).join(', ')}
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
