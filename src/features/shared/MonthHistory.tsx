import { useState } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { makeStyles } from '@/theme';
import { monthName, monthOf, shiftMonth, today, type Day, type Month } from './dates';

/** "Showing December and November", "Showing December, November and October". */
export function showingCaption(months: Month[]): string {
  const names = months.map(monthName);
  if (names.length <= 1) return `Showing ${names[0] ?? ''}`.trim();
  return `Showing ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export interface MonthHistoryProps {
  /** The months on show, from the current one on. */
  months: Month[];
  /** The month the button adds, or null when there's nothing further. */
  next: Month | null;
  /** The added month is still being read. */
  loading?: boolean;
  onShowNext: () => void;
}

/**
 * QR-History: under a list of days, a quiet "Show October" that adds the
 * next month, and "Showing December and November" once more than one is on
 * show. Every history that goes further back (or ahead) pages this way, so the
 * same gesture reads the same everywhere.
 */
export function MonthHistory({ months, next, loading = false, onShowNext }: MonthHistoryProps) {
  const styles = useStyles();
  if (!next && months.length <= 1) return null;
  return (
    <View style={styles.history}>
      {next ? (
        <Button variant="quiet" loading={loading} onPress={onShowNext} style={styles.button}>
          {`Show ${monthName(next)}`}
        </Button>
      ) : null}
      {months.length > 1 ? (
        <Text variant="caption" color="inkMuted" align="center">
          {showingCaption(months)}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * Month paging over day groups that are all on the device (Study, Health,
 * Tasks): the current month first, then each press adds up to the next month
 * that has any groups. `direction` "earlier" goes back (newest first), "later"
 * goes ahead (soonest first).
 */
export function useMonthPaging<T>(
  groups: T[],
  dayOf: (group: T) => Day,
  direction: 'earlier' | 'later' = 'earlier',
  now: Date = new Date()
): { shown: T[]; months: Month[]; next: Month | null; showNext: () => void } {
  const current = monthOf(today(now));
  const earlier = direction === 'earlier';
  const beyond = (m: Month, reach: Month) => (earlier ? m < reach : m > reach);
  /** The nearest month past `reach` that holds any groups. */
  const nextAfter = (reach: Month): Month | null => {
    let found: Month | null = null;
    for (const g of groups) {
      const m = monthOf(dayOf(g));
      if (beyond(m, reach) && (found === null || beyond(found, m))) found = m;
    }
    return found;
  };
  // Opens on the current month, or on the nearest month with any groups when it holds none,
  // so the list is never empty while there's something to show. Back to that when the
  // direction changes (Tasks: Coming up / Earlier).
  const start = groups.some((g) => !beyond(monthOf(dayOf(g)), current)) ? current : (nextAfter(current) ?? current);
  const [paged, setPaged] = useState<{ direction: string; reach: Month } | null>(null);
  const reach = paged && paged.direction === direction && !beyond(start, paged.reach) ? paged.reach : start;
  const shown = groups.filter((g) => !beyond(monthOf(dayOf(g)), reach));
  const next = nextAfter(reach);
  const months: Month[] = [];
  for (let m = current; earlier ? m >= reach : m <= reach; m = shiftMonth(m, earlier ? -1 : 1)) months.push(m);
  return { shown, months, next, showNext: () => next && setPaged({ direction, reach: next }) };
}

const useStyles = makeStyles((t) => ({
  history: { gap: t.space[1] },
  button: { alignSelf: 'center' },
}));
