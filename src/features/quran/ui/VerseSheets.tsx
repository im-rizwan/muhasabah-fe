import { useRef, useState } from 'react';
import { AccessibilityInfo, View, type TextInput } from 'react-native';
import { Button } from '@/components/ui/Button';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { toast } from '@/components/ui/Toast';
import { PrivateLine, SheetCaption } from '@/features/shared/FormParts';
import { surah as surahOf } from '@/ledger/catalogue';
import { Ayah } from '@/quran/Ayah';
import { pageOf, refText, type VerseRef } from '@/quran/places';
import type { Quran } from '@/quran/useQuran';
import { makeStyles } from '@/theme';
import { NOTE_SIZE, VERSE_NOTE_MAX } from '../looks';
import { copyText, shareText, verseName, verseToShare } from '../share';
import { creditLine } from './UnitView';
import { VerseWords } from './VerseWords';

export interface VerseSheetProps {
  visible: boolean;
  verse: VerseRef;
  quran: Quran;
  marked: boolean;
  /** They wrote about it already. */
  noted: boolean;
  /** Bookmarks and notes are the person's own: left out where nobody is signed in. */
  onMark?: (on: boolean) => void;
  onWrite?: () => void;
  /** What they read goes up to this verse. */
  onReadTo?: () => void;
  onClose: () => void;
  onClosed?: () => void;
}

/** What can be done with a verse (picture 05). */
export function VerseSheet({ visible, verse, quran, marked: isMarked, noted, onMark, onWrite, onReadTo, onClose, onClosed }: VerseSheetProps) {
  // On its way out it goes on saying what was pressed
  const said = useRef(isMarked);
  if (visible) said.current = isMarked;
  const marked = said.current;
  const text = () => verseToShare(quran, verse);
  return (
    <Sheet visible={visible} title={`${surahOf(verse.surah)?.name}, verse ${verse.verse}`} onClose={onClose} onClosed={onClosed}>
      <SheetCaption>{`${refText(verse)} · Page ${pageOf(verse)}`}</SheetCaption>
      <ListGroup>
        {onMark ? (
          <ListRow
            chevron={false}
            icon="bookmark"
            title={marked ? 'Take the bookmark off' : 'Bookmark'}
            onPress={() => {
              onClose();
              onMark(!marked);
            }}
          />
        ) : null}
        {onReadTo ? (
          <ListRow
            chevron={false}
            icon="check"
            title="I read up to here"
            onPress={() => {
              onClose();
              onReadTo();
            }}
          />
        ) : null}
        {onWrite ? <ListRow chevron={false} icon="edit" title={noted ? 'Read or change your note' : 'Write a private note'} subtitle="Only you can see it" onPress={onWrite} /> : null}
        <ListRow
          chevron={false}
          icon="copy"
          title="Copy"
          subtitle="Arabic, translation and where it is from"
          onPress={() => {
            onClose();
            void copyText(text()).then((ok) => toast.show({ message: ok ? `${verseName(verse)} copied` : 'Couldn’t copy it' }));
          }}
        />
        <ListRow
          chevron={false}
          icon="share"
          title="Share"
          onPress={() => {
            onClose();
            void shareText(text()).then((how) => how !== 'shared' && toast.show({ message: how === 'copied' ? `${verseName(verse)} copied, to paste where you like` : 'Couldn’t share it' }));
          }}
        />
      </ListGroup>
    </Sheet>
  );
}

export interface NoteSheetProps {
  visible: boolean;
  verse: VerseRef;
  quran: Quran;
  /** What they wrote before. */
  written: string;
  onSave: (text: string) => void;
  onClose: () => void;
  onClosed?: () => void;
}

/** Letters of a translation that take about a third of a phone's screen, with its Arabic above. */
const LONG_VERSE = 280;

/** What a verse means to someone, for them alone (picture 05b). */
export function NoteSheet({ visible, onClosed, ...props }: NoteSheetProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const field = useRef<TextInput>(null);
  const { verse, quran, written, onSave, onClose } = props;
  const styles = useStyles();
  const text = draft ?? written;
  const length = text.trim().length;
  const error = length > VERSE_NOTE_MAX ? `A note can be up to ${VERSE_NOTE_MAX.toLocaleString('en-GB')} characters. This one is ${length.toLocaleString('en-GB')}.` : undefined;
  const words = quran.translation.verses(verse.surah)[verse.verse - 1]!;
  // A verse that fills the sheet by itself stands under the note, or someone would scroll past all of it to write
  const long = words.length > LONG_VERSE;
  const card = (
    <View style={styles.verse}>
      <Ayah texts={quran.texts} surah={verse.surah} verse={verse.verse} size={NOTE_SIZE.arabic} />
      <VerseWords words={words} size={NOTE_SIZE.words} />
    </View>
  );
  const save = () => {
    if (error) {
      field.current?.focus();
      AccessibilityInfo.announceForAccessibility(error);
      return;
    }
    onSave(text.trim());
  };
  return (
    <Sheet
      visible={visible}
      title="Your note"
      solid
      onClose={onClose}
      onClosed={() => {
        setDraft(null);
        onClosed?.();
      }}
      actions={
        <>
          <Button variant="primary" size="lg" block disabled={!length && !written} onPress={save}>
            Save note
          </Button>
          {written ? (
            <Button variant="quiet" size="lg" block onPress={() => onSave('')}>
              Delete this note
            </Button>
          ) : null}
        </>
      }
    >
      <SheetCaption>{verseName(verse)}</SheetCaption>
      {long ? null : card}
      <View style={styles.note}>
        <TextField ref={field} label="Your note" placeholder="What it says to you today" multiline value={text} onChangeText={setDraft} error={error} />
        <PrivateLine />
      </View>
      {long ? card : null}
    </Sheet>
  );
}

/** A footnote of the translator, as they wrote it. */
export function FootnoteSheet({ note, quran, onClose, visible }: { visible: boolean; note: { verse: VerseRef; number: number; count: number } | null; quran: Quran; onClose: () => void }) {
  return (
    <Sheet visible={visible} title={`Footnote ${note?.count ?? ''}`} solid onClose={onClose}>
      {note ? (
        <>
          <Text selectable>{quran.translation.note(note.number)}</Text>
          <Text variant="caption" color="inkMuted">
            {`${verseName(note.verse)} · ${creditLine(quran.translation.credit)}`}
          </Text>
        </>
      ) : null}
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  verse: { gap: t.space[1], padding: t.space[4], borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md, backgroundColor: t.colors.surface },
  note: { gap: t.space[2] },
}));
