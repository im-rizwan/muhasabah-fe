import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { trackingSummaryApi, trackingSummaryKeys } from '@/api/tracking-summary';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { useRoutine } from '@/features/routine/queries';
import { useDayForRoutine } from '@/features/routine/useDayForRoutine';
import { today, type Day } from '@/features/shared/dates';
import { ChipGroup, SheetCaption } from '@/features/shared/FormParts';
import { ACTIVITY_WORDS, versesText } from '@/features/worship/quran';
import type { Quran } from '@/quran/useQuran';
import { makeStyles } from '@/theme';
import { countOf, type Run } from '../reading';
import { dayWords, pagesWords, readingWords, runsWords, spansOf, ticks } from '../readings';
import { READING } from '../useReading';
import { VerseRange } from './VerseRange';

/** What reading in the reader can be. The rest is logged by hand. */
const HOW = [READING, 'MEMORIZATION', 'REVISION'];

export interface ReadSheetProps {
  visible: boolean;
  /** What was read, by index: one stretch, or a few that stand apart. */
  read: readonly Run[];
  /** The day it is logged on. */
  day?: Day;
  /** Shows how the last verse begins, so it is known again. */
  quran?: Quran | null;
  onLog: (runs: readonly Run[], how: string) => void;
  /** "Not now". */
  onNo: () => void;
  /** Closed without an answer. */
  onClose: () => void;
  /** Android's Back on it. Closes it when left out. */
  onBack?: () => void;
  onClosed?: () => void;
}

/** "You read Al-Mulk 1 to 15" (picture 07): exactly that, to change and to log, or not. */
export function ReadSheet({ visible, read, day = today(), quran, onLog, onNo, onClose, onBack, onClosed }: ReadSheetProps) {
  const styles = useStyles();
  const [runs, setRuns] = useState(read);
  const [how, setHow] = useState(READING);
  useEffect(() => {
    if (visible) setRuns(read);
  }, [visible, read]);
  return (
    <Sheet
      visible={visible}
      title={`You read ${runsWords(runs)}${dayWords(day)}`}
      onClose={onClose}
      onBack={onBack}
      onClosed={onClosed}
      actions={
        <>
          <Button variant="primary" size="lg" block onPress={() => onLog(runs, how)}>
            Log it
          </Button>
          <Button variant="quiet" size="lg" block onPress={onNo}>
            Not now
          </Button>
        </>
      }
    >
      <SheetCaption>Change it if you read more or less</SheetCaption>
      {runs.map((run, i) => (
        <View key={i} style={styles.run}>
          {runs.length > 1 ? (
            <View style={styles.head}>
              <Text weight={600} style={styles.name}>
                {readingWords(run.from, run.to)}
              </Text>
              <Button variant="quiet" size="sm" accessibilityLabel={`Leave out ${readingWords(run.from, run.to)}`} onPress={() => setRuns(runs.filter((_, n) => n !== i))}>
                Leave out
              </Button>
            </View>
          ) : null}
          <VerseRange from={run.from} to={run.to} quran={quran} onChange={(from, to) => setRuns(runs.map((r, n) => (n === i ? { from, to } : r)))} />
        </View>
      ))}
      <ChipGroup heading="What you did" hideHeading>
        {HOW.map((h) => (
          <Chip key={h} selected={how === h} onChange={() => setHow(h)}>
            {ACTIVITY_WORDS[h]!}
          </Chip>
        ))}
      </ChipGroup>
      {visible ? <WhatItIs runs={runs} day={day} /> : null}
    </Sheet>
  );
}

/** "15 verses, on pages 562 and 563." and what of that day's routine it finishes. */
function WhatItIs({ runs, day }: { runs: readonly Run[]; day: Day }) {
  const styles = useStyles();
  const routine = useRoutine();
  const answer = useQuery({ queryKey: trackingSummaryKeys.day(day), queryFn: () => trackingSummaryApi.day(day) });
  const summary = useDayForRoutine(day, answer.data);
  const names = useMemo(() => ticks(routine.data, day, summary, runs.flatMap((r) => spansOf(r.from, r.to))), [routine.data, day, summary, runs]);
  const [one] = runs;
  return (
    <View style={styles.what} accessibilityLiveRegion="polite">
      <Text>{`${versesText(countOf(runs))}${runs.length === 1 && one ? `, ${pagesWords(one.from, one.to)}` : ''}.`}</Text>
      {names.map((n) => (
        <Text key={n} variant="caption" color="inkMuted">
          {`This also ticks “${n}”.`}
        </Text>
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  what: { gap: t.space[1] },
  run: { gap: t.space[2] },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  name: { flex: 1 },
}));
