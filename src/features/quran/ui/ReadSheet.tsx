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
import { today } from '@/features/shared/dates';
import { ChipGroup, SheetCaption } from '@/features/shared/FormParts';
import { ACTIVITY_WORDS, versesText } from '@/features/worship/quran';
import { makeStyles } from '@/theme';
import { pagesWords, readingWords, spansOf, ticks } from '../readings';
import { READING } from '../useReading';
import { VerseRange } from './VerseRange';

/** What reading in the reader can be. The rest is logged by hand. */
const HOW = [READING, 'MEMORIZATION', 'REVISION'];

export interface ReadSheetProps {
  visible: boolean;
  /** What was on screen, by index. */
  read: { from: number; to: number };
  onLog: (from: number, to: number, how: string) => void;
  onClose: () => void;
  onClosed?: () => void;
}

/** "You read Al-Mulk 1 to 15" (picture 07): exactly that, to change and to log, or not. */
export function ReadSheet({ visible, read, onLog, onClose, onClosed }: ReadSheetProps) {
  const [{ from, to }, setSpan] = useState(read);
  const [how, setHow] = useState(READING);
  useEffect(() => {
    if (visible) setSpan(read);
  }, [visible, read]);
  return (
    <Sheet
      visible={visible}
      title={`You read ${readingWords(from, to)}`}
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <>
          <Button variant="primary" size="lg" block onPress={() => onLog(from, to, how)}>
            Log it
          </Button>
          <Button variant="quiet" size="lg" block onPress={onClose}>
            Not now
          </Button>
        </>
      }
    >
      <SheetCaption>Change it if you read more or less</SheetCaption>
      <VerseRange from={from} to={to} onChange={(a, b) => setSpan({ from: a, to: b })} />
      <ChipGroup heading="What you did" hideHeading>
        {HOW.map((h) => (
          <Chip key={h} selected={how === h} onChange={() => setHow(h)}>
            {ACTIVITY_WORDS[h]!}
          </Chip>
        ))}
      </ChipGroup>
      {visible ? <WhatItIs from={from} to={to} /> : null}
    </Sheet>
  );
}

/** "15 verses, on pages 562 and 563." and what of today's routine that finishes. */
function WhatItIs({ from, to }: { from: number; to: number }) {
  const styles = useStyles();
  const day = today();
  const routine = useRoutine();
  const answer = useQuery({ queryKey: trackingSummaryKeys.day(day), queryFn: () => trackingSummaryApi.day(day) });
  const summary = useDayForRoutine(day, answer.data);
  const names = useMemo(() => ticks(routine.data, day, summary, spansOf(from, to)), [routine.data, day, summary, from, to]);
  return (
    <View style={styles.what} accessibilityLiveRegion="polite">
      <Text>{`${versesText(to - from + 1)}, ${pagesWords(from, to)}.`}</Text>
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
}));
