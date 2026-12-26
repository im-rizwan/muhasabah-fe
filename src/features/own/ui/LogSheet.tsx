import { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { OwnEntry, OwnItem, OwnList } from '@/api/own';
import { Button } from '@/components/ui/Button';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { SelectField } from '@/components/ui/SelectField';
import { Sheet } from '@/components/ui/Sheet';
import { Stepper } from '@/components/ui/Stepper';
import { TextField } from '@/components/ui/TextField';
import { CountRow, NOTE_MAX, noteError, NoteField, SheetCaption } from '@/features/shared/FormParts';
import { dayWithToday, today, type Day } from '@/features/shared/dates';
import { shortDay } from '@/features/routine/words';
import { makeStyles } from '@/theme';
import { daysWords, entryWords, num, numberWords, parseNumber } from '../logic';
import type { EntryValue } from '../mutations';
import { hhmm, TimeRow } from './TimeRow';

/** What is being logged, as it is typed. */
export interface LogDraft {
  /** null: a new one. */
  id: string | null;
  date: Day;
  /** The day it was on, when it's being changed. */
  was: Day;
  n: string;
  m: string;
  count: number;
  t: string;
  notes: string;
}

const MOST_COUNT = 100_000;
const LATELY = 8;

/** A new one, for now; or for a day gone by, with no time. */
export const newLog = (item: OwnItem, date: Day, now = new Date()): LogDraft => ({
  id: null, date, was: date, n: '', m: '', notes: '',
  count: item.kind === 'COUNT' ? (item.last?.n ?? 1) : 1,
  t: date === today(now) || item.kind === 'TIME' ? hhmm(now) : '',
});
export const logOf = (e: OwnEntry): LogDraft => ({ id: e.id, date: e.date, was: e.date, n: e.n === null ? '' : num(e.n).replace(/,/g, ''), m: e.m === null ? '' : num(e.m).replace(/,/g, ''), count: e.n ?? 1, t: e.t ?? '', notes: e.notes ?? '' });

/** What it comes to, or null while something is missing. */
export function valueOf(item: OwnItem, d: LogDraft): EntryValue | null {
  const notes = d.notes.trim() || null;
  const none = { n: null, m: null, t: null, notes };
  if (noteError(d.notes)) return null;
  switch (item.kind) {
    case 'DONE':
      return { ...none, t: d.t || null };
    case 'COUNT':
      return { ...none, n: d.count };
    case 'AMOUNT': {
      const [n, m] = [parseNumber(d.n), item.pair ? parseNumber(d.m) : null];
      return n === null || (item.pair && m === null) ? null : { ...none, n, m };
    }
    case 'TIME':
      return d.t ? { ...none, t: d.t } : null;
    case 'NOTE':
      return notes ? none : null;
  }
}

export interface LogSheetProps {
  visible: boolean;
  list: OwnList | null;
  item: OwnItem | null;
  draft: LogDraft;
  onDraft: (d: LogDraft) => void;
  /** What was logged of it, newest first. */
  entries: readonly OwnEntry[];
  onSave: (value: EntryValue) => void;
  onClear: () => void;
  onChooseDay: () => void;
  onOpen: (entry: OwnEntry) => void;
  onEdit: () => void;
  onClose: () => void;
  onClosed?: () => void;
}

/** Logging one thing in a list, or changing what was logged; what it was lately is under it. */
export function LogSheet({ visible, list, item, draft, onDraft, entries, onSave, onClear, onChooseDay, onOpen, onEdit, onClose, onClosed }: LogSheetProps) {
  const styles = useStyles();
  const [tried, setTried] = useState(false);
  useEffect(() => setTried(false), [visible, draft.id]);
  if (!item || !list) return <Sheet visible={visible} title="" onClose={onClose} onClosed={onClosed} />;
  const set = (part: Partial<LogDraft>) => onDraft({ ...draft, ...part });
  const editing = draft.id !== null;
  const now = today();
  const bad = tried && !valueOf(item, draft);
  const last = entries.find((e) => e.id !== draft.id) ?? null;
  const save = () => {
    if (!visible) return;
    const value = valueOf(item, draft);
    if (value) onSave(value);
    else setTried(true);
  };
  const number = (key: 'n' | 'm', label: string) => (
    <View style={styles.number}>
      <TextField
        label={label}
        value={draft[key]}
        onChangeText={(text) => set({ [key]: text })}
        placeholder={last?.[key] != null ? num(last[key]) : undefined}
        keyboardType="decimal-pad"
        inputMode="decimal"
        maxLength={12}
        error={bad && parseNumber(draft[key]) === null ? 'A number is needed' : undefined}
      />
    </View>
  );

  return (
    <Sheet
      visible={visible}
      title={item.name}
      size="large"
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <>
          <Button variant="primary" size="lg" block onPress={save}>
            {editing ? 'Save changes' : 'Log it'}
          </Button>
          <Button variant="quiet" size="lg" block onPress={() => visible && (editing ? onClear() : onEdit())}>
            {editing ? 'Clear this log' : 'Change what this is'}
          </Button>
        </>
      }
    >
      <SheetCaption>{`${list.name} · ${daysWords(item)}`}</SheetCaption>
      {item.kind === 'COUNT' ? (
        <CountRow label={numberWords(item, draft.count)} caption="Press the number to type it">
          <Stepper label={item.word ?? 'Times'} value={draft.count} onChange={(count) => set({ count })} min={1} max={MOST_COUNT} typed />
        </CountRow>
      ) : item.kind === 'AMOUNT' ? (
        <View style={styles.numbers}>
          {number('n', item.pair ? `First number${item.word ? ` (${item.word})` : ''}` : (item.word ?? 'The number'))}
          {item.pair ? number('m', 'Second number') : null}
        </View>
      ) : item.kind === 'TIME' ? (
        <TimeRow label="What time" value={draft.t} onChange={(t) => set({ t })} error={bad ? 'Choose a time' : undefined} />
      ) : item.kind === 'NOTE' ? (
        <TextField label="In your words" value={draft.notes} onChangeText={(notes) => set({ notes })} multiline error={noteError(draft.notes) ?? (bad ? 'Write a few words' : undefined)} maxLength={NOTE_MAX * 2} />
      ) : (
        <TimeRow label="When" value={draft.t} onChange={(t) => set({ t })} caption={draft.t ? undefined : 'A time isn’t needed'} />
      )}
      <SelectField label="Day" icon="today" value={dayWithToday(draft.date)} onPress={onChooseDay} />
      {item.kind === 'NOTE' ? null : <NoteField value={draft.notes} onChangeText={(notes) => set({ notes })} placeholder="Anything you want to remember" />}

      {!editing && entries.length ? (
        <ListGroup title="Lately" footer="Press one to change it.">
          {entries.slice(0, LATELY).map((e) => (
            <ListRow key={e.id} title={entryWords(item, e)} subtitle={item.kind === 'NOTE' ? undefined : (e.notes ?? undefined)} value={shortDay(e.date, now)} onPress={() => onOpen(e)} />
          ))}
        </ListGroup>
      ) : null}
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  numbers: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[3] },
  number: { flexGrow: 1, flexBasis: 130 },
}));
