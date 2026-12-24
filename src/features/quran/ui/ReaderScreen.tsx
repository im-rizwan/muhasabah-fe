import { useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useScreenInsets } from '@/components/layout/screen-insets';
import { useWebColumn } from '@/components/layout/web-column';
import { IconButton } from '@/components/ui/IconButton';
import { Loader } from '@/components/ui/Loader';
import { Notice } from '@/components/ui/Notice';
import { goBackOr } from '@/features/navigation';
import { useDelayed } from '@/features/shared/useDelayed';
import { surah as surahOf } from '@/ledger/catalogue';
import { indexOf, isVerse, verseAt, type VerseRef } from '@/quran/places';
import { useQuran } from '@/quran/useQuran';
import { makeStyles } from '@/theme';
import { useLooks } from '../looks';
import { CHOOSE_HREF } from '../routes';
import { placeWords, type Mode } from '../units';
import { LooksSheet } from './LooksSheet';
import { QuranBar } from './QuranBar';
import type { Shown } from './UnitView';
import { VerseList } from './VerseList';
import { FootnoteSheet, VerseSheet } from './VerseSheets';

const NONE_MARKED: ReadonlySet<string> = new Set();

/**
 * The reader (pictures 04, 11 to 13): the whole Quran from the verse asked for, with its translation or the Arabic alone.
 * The bar says where someone is as they read.
 */
export function ReaderScreen({ at }: { at: VerseRef }) {
  const styles = useStyles();
  const router = useRouter();
  const insets = useScreenInsets();
  const column = useWebColumn('reading');
  const { quran, failed, retry } = useQuran();
  const { looks } = useLooks();
  const waiting = useDelayed(!quran && !failed);
  const opened = indexOf(isVerse(at) ? at : { surah: 1, verse: 1 });
  const [top, setTop] = useState(opened);
  const [sheet, setSheet] = useState<'verse' | 'note' | 'looks' | null>(null);
  const [chosen, setChosen] = useState<VerseRef>(verseAt(opened));
  const [note, setNote] = useState<{ verse: VerseRef; number: number; count: number } | null>(null);
  const mode: Mode = looks.translated ? 'verses' : 'pages';

  const onVerse = useCallback((ref: VerseRef) => {
    setChosen(ref);
    setSheet('verse');
  }, []);
  const onNote = useCallback((verse: VerseRef, number: number, count: number) => {
    setNote({ verse, number, count });
    setSheet('note');
  }, []);
  const open = sheet === 'verse';
  const shown = useMemo<Shown | null>(() => quran && { quran, looks, mode, chosen: open ? chosen : null, marked: NONE_MARKED, onVerse, onNote }, [quran, looks, mode, open, chosen, onVerse, onNote]);
  // Another size or the Arabic alone lays everything out again: it begins anew at the verse that was at the top
  const [start, setStart] = useState({ verse: opened, key: 0 });
  const close = () => {
    if (sheet === 'looks') setStart((s) => ({ verse: top, key: s.key + 1 }));
    setSheet(null);
  };

  const place = verseAt(top);
  return (
    <View style={styles.screen}>
      <QuranBar
        title={surahOf(place.surah)!.name}
        caption={placeWords(top)}
        onBack={() => goBackOr('/worship?section=quran')}
        onTitle={() => router.push(CHOOSE_HREF)}
        titleHint="Choose another place"
        end={<IconButton icon="settings" label="How it looks" disabled={!quran} onPress={() => setSheet('looks')} />}
        line
      />
      {failed ? (
        <View style={styles.pad}>
          <Notice title="The Quran couldn’t load" icon="alert" actionLabel="Try again" onAction={retry}>
            Check your connection. Once it has loaded on this page, it works without one.
          </Notice>
        </View>
      ) : shown && quran ? (
        <>
          <View style={[styles.list, column.wide && styles.wide]}>
            <VerseList key={`${start.key} ${mode}`} shown={shown} start={start.verse} onSeen={setTop} bottomInset={insets.bottom} />
          </View>
          <VerseSheet visible={open} verse={chosen} quran={quran} onClose={close} />
          <FootnoteSheet visible={sheet === 'note'} note={note} quran={quran} onClose={close} />
          <LooksSheet visible={sheet === 'looks'} onClose={close} quran={quran} verse={place} />
        </>
      ) : (
        <View style={styles.waiting}>{waiting ? <Loader label="Opening the Quran" /> : null}</View>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.colors.canvas },
  list: { flex: 1 },
  wide: { alignSelf: 'center', width: '100%', maxWidth: 680 },
  pad: { padding: t.space[5] },
  waiting: { flex: 1, alignItems: 'center', justifyContent: 'center' },
}));
