import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { SelectField } from '@/components/ui/SelectField';
import { Sheet } from '@/components/ui/Sheet';
import { Stepper } from '@/components/ui/Stepper';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import type { ReferenceRow, Surah } from '@/api/worship';
import { makeStyles } from '@/theme';
import { canLogOn, shortDayValue } from '../dates';
import { parseCount } from '../dhikr';
import { activityWord, juzCaption, juzOptions, suggestedJuz, surahValue, versesError, versesText } from '../quran';
import type { QuranDraft } from '../quranDraft';
import { ChipGroup, OldLogClearNote } from './FormParts';

export const VERSES_CAPTION = 'Type a number, or use − and +';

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
  onTypeVerses: () => void;
  onSave: () => void;
  onClear: () => void;
  onClose: () => void;
  onClosed?: () => void;
}

/** QR-Log, QR-Log-error, QR-Edit. */
export function QuranLogSheet(props: QuranLogSheetProps) {
  const { visible, draft, onDraft, activities, surah, onChooseSurah, onChooseJuz, onChooseDay, onTypeVerses, onSave, onClear, onClose, onClosed } = props;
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
          <Button variant="quiet" size="lg" block onPress={onClose}>
            Cancel
          </Button>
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
      <View style={styles.versesRow}>
        <Pressable
          style={styles.versesText}
          onPress={onTypeVerses}
          accessibilityRole="button"
          accessibilityLabel={`Verses, ${versesText(draft.verses)}. Type a number`}
          accessibilityHint={error}
        >
          <Text variant="label">Verses</Text>
          <Text variant="caption" color={error ? 'danger' : 'inkMuted'} accessibilityRole={error ? 'alert' : undefined}>
            {error ?? VERSES_CAPTION}
          </Text>
        </Pressable>
        <Stepper
          label="Verses"
          value={draft.verses}
          onChange={(verses) => onDraft({ ...draft, verses })}
          min={1}
          max={Math.max(surah?.verseCount ?? 286, draft.verses)}
          unit="verse"
          unitPlural="verses"
        />
      </View>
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

/**
 * The verse count typed instead of stepped (flows/06: "verses with − / + or typed").
 * The Stepper has no typed entry, so the caption's "Type a number" opens this.
 * PROPOSED: title, field label and helper.
 */
export function VersesSheet({
  visible,
  surah,
  value,
  onDone,
  onClose,
  onClosed,
}: {
  visible: boolean;
  surah: Surah | undefined;
  value: number;
  onDone: (verses: number) => void;
  onClose: () => void;
  onClosed?: () => void;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => {
    if (visible) setText(String(value));
  }, [visible, value]);
  const n = parseCount(text);
  const error = n === null || n < 1 ? 'Count at least 1' : versesError(n, surah);
  return (
    <Sheet
      visible={visible}
      title="Verses"
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <>
          <Button variant="primary" size="lg" block disabled={!!error} onPress={() => n !== null && onDone(n)}>
            Done
          </Button>
          <Button variant="quiet" size="lg" block onPress={onClose}>
            Cancel
          </Button>
        </>
      }
    >
      <TextField
        label="How many verses"
        value={text}
        onChangeText={setText}
        keyboardType="number-pad"
        inputMode="numeric"
        autoFocus
        maxLength={3}
        helper={error ? undefined : surah ? `${surah.name} has ${versesText(surah.verseCount)}` : undefined}
        error={text.trim() ? error : undefined}
        returnKeyType="done"
        onSubmitEditing={() => !error && n !== null && onDone(n)}
      />
    </Sheet>
  );
}


const useStyles = makeStyles((t) => ({
  versesRow: {
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.md,
    paddingHorizontal: t.space[4],
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: t.space[3],
  },
  versesText: { flex: 1, minHeight: t.size.targetMin, justifyContent: 'center' },
  pair: { flexDirection: 'row', gap: t.space[3] },
  flex: { flex: 1 },
}));
