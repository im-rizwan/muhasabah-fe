import { View } from 'react-native';
import { PrayerLog } from '@/components/ui/PrayerLog';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { makeStyles } from '@/theme';
import type { PrayerLogging } from './PrayerSheets';
import type { DayPrayer } from './prayers';
import { useAfterDelay } from './useAfterDelay';

/**
 * Whether a day's logs are known. Until they are, a prayer already logged
 * (here earlier, or on another device) would show as "Log when ready", and a
 * tap would send a POST that the 409 turns into a PUT over the earlier status.
 * So the circles only show, and only log, once the day's logs have loaded.
 *
 * - known: the logs are in the cache (loaded, or laid there by a write)
 * - loading: the first fetch is under way
 * - unavailable: offline (the query is paused), or it failed with nothing to keep
 */
export type LogsState = 'known' | 'loading' | 'unavailable';

export function logsState(query: { data: unknown; fetchStatus: 'fetching' | 'paused' | 'idle' }): LogsState {
  if (query.data !== undefined) return 'known';
  return query.fetchStatus === 'fetching' ? 'loading' : 'unavailable';
}

export interface DayPrayersProps {
  state: LogsState;
  prayers: DayPrayer[];
  logging: Pick<PrayerLogging, 'onChange' | 'onRowPress'>;
  /** PrayerLog's accessible name. Default "Salah today". */
  label?: string;
}

/** The day's PrayerLog, or what stands in for it until the day's logs are known. */
export function DayPrayers({ state, prayers, logging, label }: DayPrayersProps) {
  const styles = useStyles();
  const showSkeleton = useAfterDelay(state === 'loading');

  if (state === 'known') {
    return (
      <PrayerLog
        label={label}
        prayers={prayers.map((p) => ({ name: p.label, arabic: p.arabic, time: p.time, status: p.status }))}
        onChange={logging.onChange}
        onRowPress={logging.onRowPress}
      />
    );
  }

  if (state === 'unavailable') {
    // PROPOSED: no drawn state for a day whose logs can't load (offline on a cold start)
    return (
      <View style={styles.box}>
        <Text color="inkMuted">The prayers you’ve logged will show here once they load. You can log again then.</Text>
      </View>
    );
  }

  // 00-start-here Loading: Skeletons, only after 400 ms
  return (
    <View
      style={[styles.box, styles.skeleton]}
      accessible={showSkeleton}
      accessibilityRole={showSkeleton ? 'progressbar' : undefined}
      accessibilityLabel={showSkeleton ? 'Loading the prayers' : undefined} // PROPOSED
      testID="day-prayers-loading"
    >
      {showSkeleton
        ? prayers.map((p, i) => (
            <View key={p.slot} style={styles.row}>
              <Skeleton width={36} height={36} radius={18} delay={i * 0.1} />
              <View style={styles.rowText}>
                <Skeleton width="40%" height={16} delay={i * 0.1} />
                <Skeleton width="30%" height={12} delay={i * 0.1} />
              </View>
            </View>
          ))
        : null}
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
    padding: t.space[4],
  },
  // Five 64pt rows, as PrayerLog draws them, so nothing jumps when the logs arrive
  skeleton: { minHeight: 5 * 64, paddingVertical: 0, justifyContent: 'center' },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  rowText: { flex: 1, gap: 6 },
}));
