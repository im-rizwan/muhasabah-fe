import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View, type LayoutChangeEvent } from 'react-native';
import { Chip } from '@/components/ui/Chip';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Notice } from '@/components/ui/Notice';
import { Skeleton } from '@/components/ui/Skeleton';
import { StatCard } from '@/components/ui/StatCard';
import { Text } from '@/components/ui/Text';
import { LoadError, loadErrorKind, type LoadErrorKind } from '@/features/shared/LoadError';
import { makeStyles, useTheme } from '@/theme';
import { AREAS, type Filter } from '../areas';
import type { Stat } from '../reports';

/** "Show one area": Everything, then the nine areas, scrolling sideways to the screen's edges (RH-Month). */
export function AreaChips({ value, onChange, wrap = false }: { value: Filter; onChange: (f: Filter) => void; wrap?: boolean }) {
  const styles = useStyles();
  const chips: { value: Filter; label: string }[] = [{ value: 'all', label: 'Everything' }, ...AREAS.map((a) => ({ value: a.area, label: a.label }))];
  if (wrap) {
    // Wide web windows: every area in view, wrapping onto a second line where the page is narrow
    return (
      <View style={styles.chipsWrap} role="group" accessibilityLabel="Show one area">
        {chips.map((c) => (
          <Chip key={c.value} selected={value === c.value} onChange={() => onChange(c.value)}>
            {c.label}
          </Chip>
        ))}
      </View>
    );
  }
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.bleed}
      contentContainerStyle={styles.chips}
      accessibilityLabel="Show one area"
    >
      {chips.map((c) => (
        <Chip key={c.value} selected={value === c.value} onChange={() => onChange(c.value)}>
          {c.label}
        </Chip>
      ))}
    </ScrollView>
  );
}

/** Earlier, the range in words (spoken when it changes), Later. */
export function RangeNav({
  heading,
  canEarlier,
  canLater,
  onEarlier,
  onLater,
}: {
  heading: string;
  canEarlier: boolean;
  canLater: boolean;
  onEarlier: () => void;
  onLater: () => void;
}) {
  const styles = useStyles();
  return (
    <View style={styles.nav}>
      <IconButton icon="chevron-left" label="Earlier" disabled={!canEarlier} onPress={onEarlier} />
      <Text variant="headline" align="center" accessibilityLiveRegion="polite" style={styles.navText}>
        {heading}
      </Text>
      <IconButton icon="chevron-right" label="Later" disabled={!canLater} onPress={onLater} />
    </View>
  );
}

/** A custom range's line: the dates and Change (RH-Year), or a report's (RH-Report-*: label, ink-muted). */
export function RangeLine({ words, onChange, quiet = false }: { words: string; onChange: () => void; quiet?: boolean }) {
  const styles = useStyles();
  return (
    <View style={styles.line}>
      <Text variant={quiet ? 'label' : 'headline'} color={quiet ? 'inkMuted' : undefined} accessibilityLiveRegion="polite" style={styles.lineText}>
        {words}
      </Text>
      <Button variant="quiet" size="sm" onPress={onChange} accessibilityHint="Choose the dates to show">
        Change
      </Button>
    </View>
  );
}

/** "How the shades work": opens the sheet (RH-Shades). */
export function ShadesLink({ onPress }: { onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.link}>
      {({ pressed }) => (
        <>
          <Icon name="alert" size={20} color={pressed ? 'accentPressed' : 'accent'} />
          <Text variant="label" color={pressed ? 'accentPressed' : 'accent'}>
            How the shades work
          </Text>
        </>
      )}
    </Pressable>
  );
}

/**
 * The web's wide Rhythm (see layout.web.ts): the range's line and calendar on
 * the left (5 of 12), the totals and reports on the right (7 of 12). The
 * right column starts level with the calendar card, under the range's line.
 */
export function RhythmColumns({ head, left, right }: { head: ReactNode; left: ReactNode; right: ReactNode }) {
  const styles = useStyles();
  const t = useTheme();
  const [headHeight, setHeadHeight] = useState(0);
  return (
    <View style={styles.columns} testID="rhythm-columns">
      <View style={styles.left}>
        <View onLayout={(e: LayoutChangeEvent) => setHeadHeight(e.nativeEvent.layout.height)}>{head}</View>
        {left}
      </View>
      <View style={[styles.right, { paddingTop: headHeight ? headHeight + t.space[6] : 0 }]} testID="rhythm-side">
        {right}
      </View>
    </View>
  );
}

/** Two stat cards side by side. */
export function StatPair({ stats }: { stats: Stat[] }) {
  const styles = useStyles();
  return (
    <View style={styles.pair}>
      {stats.map((s) => (
        <StatCard key={s.label} value={s.value} label={s.label} style={styles.flex} />
      ))}
    </View>
  );
}

/**
 * RH-Loading: the calendar, two stats and three rows as quiet blocks, with one
 * status for screen readers. With `head` (the web's wide Rhythm) the blocks
 * sit in the same two columns the page will have.
 */
export function RhythmSkeleton({ calendarHeight = 300, head }: { calendarHeight?: number; head?: ReactNode }) {
  const styles = useStyles();
  const t = useTheme();
  const calendar = <Skeleton height={calendarHeight} radius={t.radius.lg} delay={0} />;
  const totals = (
    <>
      <View style={styles.pair}>
        <Skeleton height={96} radius={t.radius.md} delay={0.1} style={styles.flex} />
        <Skeleton height={96} radius={t.radius.md} delay={0.15} style={styles.flex} />
      </View>
      {[0.2, 0.25, 0.3].map((d) => (
        <Skeleton key={d} height={60} radius={t.radius.md} delay={d} />
      ))}
    </>
  );
  if (head) {
    return (
      <RhythmColumns
        head={head}
        left={
          <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading your rhythm">
            {calendar}
          </View>
        }
        right={<View style={styles.skeleton}>{totals}</View>}
      />
    );
  }
  return (
    <View style={styles.skeleton} accessible accessibilityRole="progressbar" accessibilityLabel="Loading your rhythm">
      {calendar}
      {totals}
    </View>
  );
}

// ── The states the Rhythm screen and the reports share (RH-Offline, RH-Error) ──

/** Offline with something on the device: what it shows and why (RH-Offline). */
export function OfflineCopyNotice() {
  return (
    <Notice title="You’re offline" icon="alert">
      Showing what’s on this device. Days logged on another phone show up once you’re back online.
    </Notice>
  );
}

/**
 * Nothing to show for these dates: the load failed (RH-Error, the app's
 * LoadError, which also says calmly when the server is still waking), or
 * offline with nothing on the device. The Rhythm screen adds the empty state
 * under the note (`withEmpty`, flows/00); a report shows the note alone.
 */
export function RangeLoadNotice({ kind, error, onRetry, withEmpty = false }: { kind: 'failed' | 'offline'; error?: unknown; onRetry: () => void; withEmpty?: boolean }) {
  const shown = kind === 'offline' ? 'deviceOffline' : loadErrorKind(error);
  return (
    <>
      {shown === 'deviceOffline' ? (
        <Notice title="You’re offline" icon="alert" actionLabel="Try again" onAction={onRetry}>
          These dates haven’t been opened on this device yet. They show up once you’re back online.
        </Notice>
      ) : (
        <LoadError what="these dates" error={error} onRetry={onRetry} />
      )}
      {withEmpty ? (
        <EmptyState icon="rhythm" title="Nothing to show right now">
          {EMPTY_BODY[shown]}
        </EmptyState>
      ) : null}
    </>
  );
}

const EMPTY_BODY: Record<LoadErrorKind | 'deviceOffline', string> = {
  // RH-Error
  failed: 'Try a shorter range, or try again in a moment.',
  // PROPOSED (no drawn state)
  offline: 'Try again once you’re back online.',
  deviceOffline: 'Try again once you’re back online.',
  waking: 'Try again in a moment.',
};

const useStyles = makeStyles((t) => ({
  bleed: { marginHorizontal: -t.space[5], flexGrow: 0 },
  chips: { gap: t.space[2], paddingHorizontal: t.space[5] },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[2] },
  navText: { flex: 1 },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[3] },
  lineText: { flex: 1 },
  link: { flexDirection: 'row', alignItems: 'center', gap: t.space[1], minHeight: t.size.targetMin, alignSelf: 'flex-start' },
  pair: { flexDirection: 'row', gap: t.space[3] },
  flex: { flex: 1 },
  skeleton: { gap: t.space[3] },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space[8] },
  left: { flexGrow: 5, flexShrink: 1, flexBasis: 0, minWidth: 0, gap: t.space[6] },
  right: { flexGrow: 7, flexShrink: 1, flexBasis: 0, minWidth: 0, gap: t.space[6] },
}));
