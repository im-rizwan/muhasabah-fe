// Copied from feat/worship (src/features/worship) so Growth doesn't depend on an unmerged branch; fold the two together once both are in main.
import { View } from 'react-native';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { makeStyles, useTheme } from '@/theme';

export interface SectionSkeletonProps {
  /** Two stat cards above the list (Study, Health). */
  stats?: boolean;
  /** The log button under the stat cards (Study). */
  button?: boolean;
  /** Rows in the list block. */
  rows: number;
}

/**
 * GR-Study-loading, GR-Skills-loading, HL-Loading: quiet blocks where the section will be, with one
 * "Loading" status for screen readers. Shown only after 400ms (useDelayed).
 */
export function SectionSkeleton({ stats = false, button = false, rows }: SectionSkeletonProps) {
  const styles = useStyles();
  const t = useTheme();
  const listDelay = 0.2;
  return (
    <>
      {stats ? (
        <>
          <View style={styles.stats}>
            <Skeleton height={96} radius={t.radius.md} delay={0} style={styles.flex} />
            <Skeleton height={96} radius={t.radius.md} delay={0.1} style={styles.flex} />
          </View>
        </>
      ) : null}
      {button ? <Skeleton height={t.size.controlLg} radius={t.radius.full} delay={0.15} /> : null}
      <View style={styles.list}>
        <Skeleton width="35%" height={12} radius={t.radius.xs} delay={listDelay} />
        {Array.from({ length: rows }, (_, i) => (
          <Skeleton key={i} height={60} radius={t.radius.md} delay={listDelay + 0.05 * (i + 1)} />
        ))}
      </View>
      <Text variant="caption" color="inkMuted" align="center" accessibilityLiveRegion="polite">
        Loading
      </Text>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  stats: { flexDirection: 'row', gap: t.space[3] },
  flex: { flex: 1 },
  list: { gap: t.space[2] },
}));
