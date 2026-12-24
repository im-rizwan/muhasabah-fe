import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { surah as surahOf } from '@/ledger/catalogue';
import { pageOf, refText, type VerseRef } from '@/quran/places';
import type { Quran } from '@/quran/useQuran';
import { copyText, shareText, verseName, verseToShare } from '../share';
import { creditLine } from './UnitView';

/** What can be done with a verse (picture 05). */
export function VerseSheet({ visible, verse, quran, onClose, onClosed }: { visible: boolean; verse: VerseRef; quran: Quran; onClose: () => void; onClosed?: () => void }) {
  const text = () => verseToShare(quran, verse);
  return (
    <Sheet visible={visible} title={`${surahOf(verse.surah)?.name}, verse ${verse.verse}`} onClose={onClose} onClosed={onClosed}>
      <Text variant="caption" color="inkMuted">
        {`${refText(verse)} · Page ${pageOf(verse)}`}
      </Text>
      <ListGroup>
        <ListRow
          icon="copy"
          title="Copy"
          subtitle="Arabic, translation and where it is from"
          onPress={() => {
            onClose();
            void copyText(text()).then((ok) => toast.show({ message: ok ? `${verseName(verse)} copied` : 'Couldn’t copy it' }));
          }}
        />
        <ListRow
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

/** A footnote of the translator, as they wrote it. */
export function FootnoteSheet({ note, quran, onClose, visible }: { visible: boolean; note: { verse: VerseRef; number: number; count: number } | null; quran: Quran; onClose: () => void }) {
  return (
    <Sheet visible={visible} title={`Footnote ${note?.count ?? ''}`} onClose={onClose}>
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
