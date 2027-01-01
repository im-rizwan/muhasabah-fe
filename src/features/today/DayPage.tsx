import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { Enter } from '@/components/motion/Enter';
import { Button } from '@/components/ui/Button';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Text } from '@/components/ui/Text';
import { hijriLabel } from '@/features/shared/hijri';
import { SectionSkeleton } from '@/features/shared/SectionSkeleton';
import { useDelayed } from '@/features/shared/useDelayed';
import { makeStyles } from '@/theme';
import { longDay, parseDay } from './date';
import { DayPrayers } from './DayPrayers';
import { DayTabs, type DayTab } from './DayTabs';
import { FoldedRows } from './FoldedRows';
import { LogElse } from './LogElse';
import { OtherIbadah } from './OtherIbadah';
import type { PastPieces } from './PastDay';

/** Past this text size the way back goes under the day's name. */
const BESIDE_UP_TO = 1.4;

export interface DayPageProps {
  day: string;
  /** "Yesterday" or "Saturday 12 December". */
  name: string;
  /** Null while its things are read. */
  past: PastPieces | null;
  tab: DayTab;
  onTab: (tab: DayTab) => void;
  now: Date;
  columns: boolean;
  onToday: () => void;
  onLog: () => void;
}

/**
 * The page under the bar while the bar shows a day gone by. One rule: what
 * stands here belongs to that day, and a tick or a log goes to it. So the day
 * is named at the top and in its headings, and everything that is only ever
 * about now isn't here: where they stopped in the Quran, the goals, what is
 * coming up, adding a task and screen time.
 */
export function DayPage({ day, name, past, tab, onTab, now, columns, onToday, onLog }: DayPageProps) {
  const styles = useStyles();
  const yesterday = name === 'Yesterday';
  const large = useWindowDimensions().fontScale > BESIDE_UP_TO;
  const waits = useDelayed(!past);
  // "Salah yesterday", "Salah on 28 December"
  const when = yesterday ? 'yesterday' : `on ${longDay(day).split(' ').slice(1).join(' ')}`;
  const head = (
    <View style={[styles.head, large && styles.under]}>
      <View style={large ? undefined : styles.words}>
        <Text variant="title2" accessibilityRole="header" aria-level={2} accessibilityLiveRegion="polite">
          {name}
        </Text>
        <Text variant="caption" color="inkMuted">
          {[yesterday ? longDay(day) : null, hijriLabel(day), parseDay(day).getFullYear() === now.getFullYear() ? null : String(parseDay(day).getFullYear())].filter(Boolean).join(' · ')}
        </Text>
      </View>
      <Button variant="secondary" size="md" onPress={onToday}>
        Back to today
      </Button>
    </View>
  );
  const page = (first: ReactNode, second: ReactNode) => (
    <Enter key={`${day} ${!!past}`} style={styles.page}>
      {columns ? (
        <View style={styles.grid}>
          <View style={styles.column}>{first}</View>
          <View style={styles.column}>{second}</View>
        </View>
      ) : (
        <>
          {first}
          {second}
        </>
      )}
    </Enter>
  );
  return (
    <View style={styles.page} testID="day-page">
      {head}
      {!past
        ? waits
          ? page(<SectionSkeleton rows={5} />, null)
          : null
        : page(
            <>
              <View style={styles.section}>
                <SectionTitle>{`${past.parts.ibadah.items.length ? 'Ibadah' : 'Salah'} ${when}`}</SectionTitle>
                <DayPrayers
                  state={past.state}
                  label={`Salah ${when}`}
                  prayers={past.prayers}
                  words={past.words}
                  logging={past.logging}
                  footer={past.parts.ibadah.items.length ? <OtherIbadah part={past.parts.ibadah} ready day={day} past /> : null}
                />
              </View>
              {past.parts.quran.items.length || past.verses ? (
                <View style={styles.section} testID="quran-that-day">
                  <SectionTitle note={past.verses ? `${past.verses} ${past.verses === 1 ? 'verse' : 'verses'}` : undefined}>{`Quran ${when}`}</SectionTitle>
                  {past.parts.quran.items.length ? (
                    <View style={styles.card}>
                      <FoldedRows items={past.parts.quran.items} show={3} ready day={day} label="What you set out to read" doneToo />
                    </View>
                  ) : null}
                </View>
              ) : null}
            </>,
            <>
              <DayTabs
                tab={tab === 'goals' ? 'routine' : tab}
                onTab={onTab}
                day={day}
                now={now}
                counts={false}
                ready
                routine={{ part: past.parts.routine, begun: true, about: null, onAdd: null }}
                tasks={{ all: past.tasks, left: 0, soon: [], ready: true }}
                goals={null}
                holds={[]}
                plan={past.plan}
              />
              <LogElse rows={past.rows} title={yesterday ? 'Log something for yesterday' : 'Log something for this day'} logged={yesterday ? 'Logged yesterday' : 'Logged that day'} onLog={onLog} />
            </>
          )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  page: { gap: t.space[6] },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], paddingHorizontal: t.space[1] },
  under: { flexDirection: 'column', alignItems: 'stretch' },
  words: { flex: 1, minWidth: 0 },
  section: { gap: t.space[2] },
  card: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md, overflow: 'hidden' },
  grid: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space[8] },
  column: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, gap: t.space[6] },
}));
