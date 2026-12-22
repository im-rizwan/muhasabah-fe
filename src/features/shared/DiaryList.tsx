import { format } from 'date-fns';
import { View } from 'react-native';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Text } from '@/components/ui/Text';
import { makeStyles } from '@/theme';
import { dayWithToday, fromDay, monthName, monthOf, today, weekStart, type Day } from './dates';

export interface DiaryRow {
  key: string;
  title: string;
  subtitle?: string;
  value?: string;
  onPress: () => void;
}

export interface DiaryListProps<T> {
  /** What there is, by day, newest day first. */
  groups: { day: Day; items: T[] }[];
  row: (item: T) => DiaryRow;
}

/** "This week" (from Monday), "Earlier in December" for the rest of this month, then a month's name ("November", "December 2025"). */
export function periodOf(day: Day, now: Date = new Date()): string {
  const t = today(now);
  if (day >= weekStart(t) && day <= t) return 'This week';
  const month = monthOf(day);
  if (month === monthOf(t)) return `Earlier in ${monthName(month)}`;
  const year = month.slice(0, 4);
  return year === t.slice(0, 4) ? monthName(month) : `${monthName(month)} ${year}`;
}

/**
 * What a person logged, as a diary reads: one card for this week, one for the
 * rest of the month, then one a month, with the day in the margin beside the
 * first thing logged on it. Quran, Study, Health, Fasts and Giving all keep
 * their past this way, so a long history is a page to skim rather than a stack
 * of headings.
 */
export function DiaryList<T>({ groups, row }: DiaryListProps<T>) {
  const now = new Date();
  const periods: { title: string; days: DiaryListProps<T>['groups'] }[] = [];
  for (const g of groups) {
    const title = periodOf(g.day, now);
    const last = periods[periods.length - 1];
    if (last?.title === title) last.days.push(g);
    else periods.push({ title, days: [g] });
  }
  return (
    <>
      {periods.map((p) => (
        <ListGroup key={p.title} title={p.title}>
          {p.days.flatMap(({ day, items }) =>
            items.map((item, i) => {
              const { key, ...rest } = row(item);
              return <ListRow key={key} {...rest} lead={<DayMark day={day} shown={i === 0} isToday={day === today(now)} />} spokenLead={dayWithToday(day, now)} chevron />;
            })
          )}
        </ListGroup>
      ))}
    </>
  );
}

/** "Mon" over "14" in the margin; blank, but as wide, for the rest of that day's rows. */
function DayMark({ day, shown, isToday }: { day: Day; shown: boolean; isToday: boolean }) {
  const styles = useStyles();
  if (!shown) return <View style={styles.day} />;
  const d = fromDay(day);
  return (
    <View style={styles.day}>
      <Text variant="caption" color={isToday ? 'accentInk' : 'inkMuted'} numberOfLines={1}>
        {format(d, 'EEE')}
      </Text>
      <Text variant="label" weight={600} color={isToday ? 'accentInk' : 'ink'} tabular>
        {format(d, 'd')}
      </Text>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  day: { minWidth: 30, alignItems: 'center' },
}));
