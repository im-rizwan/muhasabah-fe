import type { ReactNode } from 'react';
import { View } from 'react-native';
import { trackingPrayerKeys, type DailyPrayerLog, type Paginated } from '@/api/tracking-prayers';
import { MARK_SIZE } from '@/components/ui/Mark';
import { PrayerLog } from '@/components/ui/PrayerLog';
import { Skeleton } from '@/components/ui/Skeleton';
import { usePendingWrites } from '@/sync';
import { makeStyles } from '@/theme';
import type { PrayerLogging } from './PrayerSheets';
import type { DayPrayer, RowWords } from './prayers';
import { useDelayed } from '@/features/shared/useDelayed';

/**
 * Whether a day's logs are known. Logging never waits for them (ARCHITECTURE,
 * flows/00 "Offline: logging still works"): the circles show and log either
 * way. A tap made while they aren't known is "blind" (LogPrayerVars.blind):
 * if the prayer turns out to be logged already, that log is kept.
 *
 * - known: the logs are in the cache (loaded, or laid there by a write)
 * - loading: the first fetch is under way, for at most LOGS_WAIT_MS
 * - unknown: offline (the query is paused), it failed with nothing to keep
 *   (a fetch after that failure included, e.g. the refresh once a write is
 *   sent or Try again: what's on screen stays, open sheets too), or it is
 *   taking longer than LOGS_WAIT_MS
 */
export type LogsState = 'known' | 'loading' | 'unknown';

/** What logsState reads of a query (its useQuery result). */
export interface LogsQuery {
  data: unknown;
  fetchStatus: 'fetching' | 'paused' | 'idle';
  /** Times its fetch has failed. A new fetch of a query with no data resets its status and error, not this. */
  errorUpdateCount: number;
}

/** How long the Skeletons may stand in for the circles while the day's logs load. */
export const LOGS_WAIT_MS = 2_000;

export function logsState(query: LogsQuery): LogsState {
  if (query.data !== undefined) return 'known';
  return query.fetchStatus === 'fetching' && query.errorUpdateCount === 0 ? 'loading' : 'unknown';
}

/** logsState, with a load that takes longer than LOGS_WAIT_MS counted as unknown, so the circles show. */
export function useLogsState(query: LogsQuery): LogsState {
  const state = logsState(query);
  const waitedEnough = useDelayed(state === 'loading', LOGS_WAIT_MS);
  return state === 'loading' && waitedEnough ? 'unknown' : state;
}

/** An empty day list, to lay this device's pending writes on while the day's logs aren't known. */
export const NO_LOGS: Paginated<DailyPrayerLog> = { items: [], total: 0, page: 1, totalPages: 0, limit: 100 };

/**
 * The day's logs to show: the query's when known; otherwise what this device
 * has logged for that day, still queued or sent while the logs weren't known
 * (its optimistic updates never create the query's data, so they'd show
 * nowhere else; a blind tap that kept a log already there shows that log).
 */
export function usePendingLogs(day: string, known: boolean): DailyPrayerLog[] {
  return usePendingWrites(trackingPrayerKeys.daily(day), NO_LOGS, !known).items;
}

const ROW = 60;

export interface DayPrayersProps {
  state: LogsState;
  prayers: DayPrayer[];
  logging: Pick<PrayerLogging, 'onMark' | 'onRowPress'>;
  /** What each row says and which one is due (rowWords); the statuses' own words without it. */
  words?: RowWords[];
  /** Drawn over the rows in the same card (Today: the day's arc). */
  header?: ReactNode;
  /** Drawn under the rows in the same card, once they are there. */
  footer?: ReactNode;
  /** A row above the five: last night's Isha, until Fajr. */
  before?: { prayer: DayPrayer; words: RowWords; onMark: () => void; onRowPress: () => void } | null;
  /** PrayerLog's accessible name. Default "Salah today". */
  label?: string;
}

/** The day's PrayerLog, or Skeletons for a moment while the day's logs load. */
export function DayPrayers({ state, prayers, logging, words, header, footer, before, label }: DayPrayersProps) {
  const styles = useStyles();
  const showSkeleton = useDelayed(state === 'loading');

  if (state !== 'loading') {
    const rows = [...(before ? [before.prayer] : []), ...prayers];
    const said = [...(before ? [before.words] : []), ...(words ?? [])];
    const at = (i: number) => i - rows.length + prayers.length;
    return (
      <PrayerLog
        label={label}
        prayers={rows.map((p, i) => ({ name: p.label, arabic: p.arabic, time: p.time, status: p.status, ...said[i] }))}
        header={header}
        footer={footer}
        onMark={(i) => (before && i === 0 ? before.onMark() : logging.onMark(at(i)))}
        onRowPress={(i) => (before && i === 0 ? before.onRowPress() : logging.onRowPress(at(i)))}
      />
    );
  }

  // 00-start-here Loading: Skeletons, only after 400 ms (and only until LOGS_WAIT_MS)
  return (
    <View style={styles.box}>
      {header ? <View style={styles.head}>{header}</View> : null}
      <View
        style={styles.skeleton}
        accessible={showSkeleton}
        accessibilityRole={showSkeleton ? 'progressbar' : undefined}
        accessibilityLabel={showSkeleton ? 'Loading the prayers' : undefined} // PROPOSED
        testID="day-prayers-loading"
      >
        {showSkeleton
          ? prayers.map((p, i) => (
              <View key={p.slot} style={styles.row}>
                <Skeleton width={MARK_SIZE} height={MARK_SIZE} radius={MARK_SIZE / 2} delay={i * 0.1} />
                <View style={styles.rowText}>
                  <Skeleton width="40%" height={16} delay={i * 0.1} />
                  <Skeleton width="30%" height={12} delay={i * 0.1} />
                </View>
              </View>
            ))
          : null}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  box: {
    alignSelf: 'stretch',
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.line,
    borderRadius: t.radius.md,
  },
  head: { borderBottomWidth: 1, borderBottomColor: t.colors.line },
  // Five rows as high as PrayerLog draws them, so nothing jumps when the logs arrive
  skeleton: { minHeight: 5 * ROW, paddingHorizontal: t.space[4], justifyContent: 'center' },
  row: { minHeight: ROW, flexDirection: 'row', alignItems: 'center', gap: t.space[4] },
  rowText: { flex: 1, gap: 6 },
}));
