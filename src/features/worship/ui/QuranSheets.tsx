import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { SelectField } from '@/components/ui/SelectField';
import { Sheet } from '@/components/ui/Sheet';
import { Stepper } from '@/components/ui/Stepper';
import { Text } from '@/components/ui/Text';
import type { ReferenceRow, Surah } from '@/api/worship';
import { VerseRange } from '@/features/quran/ui/VerseRange';
import { indexOf, juzOf, verseAt } from '@/quran/places';
import { makeStyles } from '@/theme';
import { shortDayValue } from '@/features/shared/dates';
import { canLogOn } from '@/features/shared/dayOne';
import { activityWord, juzCaption, juzOptions, suggestedJuz, surahValue, versesError } from '../quran';
import type { QuranDraft } from '../quranDraft';
import { ChipGroup, CountRow, OldLogClearNote } from '@/features/shared/FormParts';

/** Al-Baqarah's verses, the most any surah has. */
const LONGEST_SURAH = 286;

/** "A reading, today" or "A reading, Sunday 13 December" (QR-Edit). */
export function editTitle(draft: Pick<QuranDraft, 'prevDate' | 'date'>): string {
  const day = draft.prevDate ?? draft.date;
  const v = shortDayValue(day);
  return `A reading, ${v === 'Today' || v === 'Yesterday' ? v.toLowerCase() : v}`;
}

export interface QuranLogSheetProps {
  visible: boolean;
  draft: QuranDraft;
  onDraft: (d: QuranDraft) => void;
  activities: ReferenceRow[];
  surah: Surah | undefined;
  onChooseSurah: () => void;
  onChooseJuz: () => void;
  onChooseDay: () => void;
  onSave: () => void;
  onClear: () => void;
  onClose: () => void;
  onClosed?: () => void;
}

/** QR-Log, QR-Log-error, QR-Edit. */
export function QuranLogSheet(props: QuranLogSheetProps) {
  const { visible, draft, onDraft, activities, surah, onChooseSurah, onChooseJuz, onChooseDay, onSave, onClear, onClose, onClosed } = props;
  const styles = useStyles();
  const editing = !!draft.id;
  const error = versesError(draft.verses, surah);
  // The surah and activity must be known here too (the surahs may not have loaded): Save never does nothing
  const canSave = !!surah && activities.some((a) => a.id === draft.activityId) && draft.verses >= 1 && !error;

  return (
    <Sheet
      visible={visible}
      title={editing ? editTitle(draft) : 'Log reading'}
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <>
          <Button variant="primary" size="lg" block disabled={!canSave} onPress={onSave}>
            {editing ? 'Save changes' : 'Save'}
          </Button>
          {editing ? (
            <Button variant="quiet" size="lg" block onPress={onClear}>
              Clear this log
            </Button>
          ) : null}
          {editing && !canLogOn(draft.prevDate ?? draft.date) ? <OldLogClearNote /> : null}
        </>
      }
    >
      <ChipGroup heading="What you did">
        {activities.map((a) => (
          <Chip key={a.id} selected={draft.activityId === a.id} onChange={() => onDraft({ ...draft, activityId: a.id })}>
            {activityWord(a)}
          </Chip>
        ))}
      </ChipGroup>
      <SelectField label="Surah" icon="quran" value={surah ? surahValue(surah) : undefined} placeholder="Choose" onPress={onChooseSurah} />
      {draft.from && draft.surahNumber ? (
        <VerseRange
          from={indexOf({ surah: draft.surahNumber, verse: draft.from })}
          to={indexOf({ surah: draft.surahNumber, verse: draft.from + draft.verses - 1 })}
          onChange={(from, to) => onDraft({ ...draft, from: verseAt(from).verse, verses: to - from + 1, juz: draft.juz && juzOf(verseAt(from)) })}
        />
      ) : (
        <CountRow
          label="Verses"
          caption={error ?? (draft.verses < 1 ? 'Count at least 1' : undefined)}
          captionTone="danger"
        >
          <Stepper
            label="Verses"
            value={draft.verses}
            onChange={(verses) => onDraft({ ...draft, verses })}
            min={0}
            // The longest surah's count: a number too many for this one is kept, and says so
            max={LONGEST_SURAH}
            typed
            unit="verse"
            unitPlural="verses"
          />
        </CountRow>
      )}
      <View style={styles.pair}>
        <View style={styles.flex}>
          <SelectField label="Juz (optional)" value={draft.juz ? String(draft.juz) : undefined} placeholder="Choose" onPress={onChooseJuz} />
        </View>
        <View style={styles.flex}>
          <SelectField label="Day" icon="today" value={shortDayValue(draft.date)} onPress={onChooseDay} />
        </View>
      </View>
    </Sheet>
  );
}

/** QR-Juz: which juz the reading was in. Only the juz the surah runs across can be chosen (the API refuses others). */
export function JuzSheet({
  visible,
  surah,
  value,
  onDone,
  onClose,
  onClosed,
}: {
  visible: boolean;
  surah: Surah | undefined;
  value: number | null;
  onDone: (juz: number | null) => void;
  onClose: () => void;
  onClosed?: () => void;
}) {
  const [choice, setChoice] = useState<string>(value ? `j${value}` : 'none');
  useEffect(() => {
    if (visible) setChoice(value ? `j${value}` : 'none');
  }, [visible, value]);
  const suggested = suggestedJuz(surah);
  const options = [
    { value: 'none', label: 'Leave it out', description: 'Juz is optional' },
    ...juzOptions(surah).map((j) => ({ value: `j${j}`, label: `Juz ${j}`, meta: j === suggested && surah && surah.juzStart !== surah.juzEnd ? 'Suggested' : undefined })),
  ];
  return (
    <Sheet
      visible={visible}
      title="Juz"
      onClose={onClose}
      onClosed={onClosed}
      size={options.length > 6 ? 'large' : 'content'}
      actions={
        <Button variant="primary" size="lg" block onPress={() => onDone(choice === 'none' ? null : Number(choice.slice(1)))}>
          Done
        </Button>
      }
    >
      <Text variant="caption" color="inkMuted">
        {juzCaption(surah)}
      </Text>
      <RadioGroup label="Juz" options={options} value={choice} onChange={setChoice} />
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  pair: { flexDirection: 'row', gap: t.space[3] },
  flex: { flex: 1 },
}));
