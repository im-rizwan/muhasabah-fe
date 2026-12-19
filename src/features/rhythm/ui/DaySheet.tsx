import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { Button } from '@/components/ui/Button';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { trackingSummaryApi, trackingSummaryKeys } from '@/api/tracking-summary';
import { dayCaption, dayRows, nothingLine } from '../dayDetail';
import { longDay, type Day } from '../dates';
import { useIsMissed } from '../queries';
import type { InsightDay } from '../shades';

export interface DaySheetProps {
  /** The day open in the sheet, or null when it's shut. */
  day: Day | null;
  entry: InsightDay | undefined;
  today: Day;
  onClose: () => void;
  onClosed?: () => void;
}

/**
 * RH-Day: what was logged on a day, then "Open this day". The day's lists
 * come from GET /tracking/summary?date= (the query Today shares), so a day
 * opened on Today and here is read once.
 */
export function DaySheet({ day, entry, today, onClose, onClosed }: DaySheetProps) {
  const isMissed = useIsMissed();
  const shown = day ?? today;
  const summary = useQuery({
    queryKey: trackingSummaryKeys.day(shown),
    queryFn: () => trackingSummaryApi.day(shown),
    enabled: day !== null && !!entry,
  });
  const rows = useMemo(() => dayRows(entry, summary.data, isMissed), [entry, summary.data, isMissed]);
  const nothing = nothingLine(entry);

  return (
    <Sheet
      visible={day !== null}
      title={longDay(shown, today)}
      onClose={onClose}
      onClosed={onClosed}
      actions={
        // Today is the one day with a screen of its own to open (Worship › Salah keeps its own day)
        shown === today ? (
          <Button
            variant="secondary"
            size="lg"
            block
            onPress={() => {
              onClose();
              router.navigate('/today');
            }}
          >
            Open this day
          </Button>
        ) : undefined
      }
    >
      <Text variant="caption" color="inkMuted">
        {dayCaption(shown, entry)}
      </Text>
      {rows.length ? (
        <ListGroup title="What you logged">
          {rows.map((r) => (
            // The details follow once the day's lists are in; the areas show at once
            <ListRow key={r.area} icon={r.icon} title={r.title} subtitle={r.subtitle} />
          ))}
        </ListGroup>
      ) : null}
      {nothing ? (
        <Text variant="caption" color="inkMuted">
          {nothing}
        </Text>
      ) : null}
    </Sheet>
  );
}
