import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { BackHandler, View } from 'react-native';
import { useScreenInsets } from '@/components/layout/screen-insets';
import { useWebColumn } from '@/components/layout/web-column';
import { IconButton } from '@/components/ui/IconButton';
import { Loader } from '@/components/ui/Loader';
import { Notice } from '@/components/ui/Notice';
import { goBackOr } from '@/features/navigation';
import { today } from '@/features/shared/dates';
import { useDelayed } from '@/features/shared/useDelayed';
import { useSheetFlow } from '@/features/shared/useSheetFlow';
import { markVerse, noteVerse } from '@/features/worship/mutations';
import { useQuranKept } from '@/features/worship/queries';
import { surah as surahOf } from '@/ledger/catalogue';
import { indexOf, isVerse, refText, verseAt, type VerseRef } from '@/quran/places';
import { useQuran } from '@/quran/useQuran';
import { useOfflineMutation } from '@/sync';
import { makeStyles } from '@/theme';
import { useLooks } from '../looks';
import type { Part, Run } from '../reading';
import { logReading } from '../readings';
import { verseName } from '../share';
import { placeWords, type Mode } from '../units';
import { ReadingContext, useWatch } from '../useReading';
import type { Visit } from '../visit';
import { useQuranWays } from '../ways';
import { LooksSheet } from './LooksSheet';
import { QuranBar } from './QuranBar';
import { ReadSheet } from './ReadSheet';
import { ReadSoFar, SO_FAR_ROOM } from './ReadSoFar';
import type { Shown } from './UnitView';
import { VerseList } from './VerseList';
import { FootnoteSheet, NoteSheet, VerseSheet } from './VerseSheets';

type Sheets = 'verse' | 'write' | 'footnote' | 'looks' | 'read';

/**
 * The reader (pictures 04, 11 to 13): the whole Quran from the verse asked for, with its translation or the Arabic alone.
 * The bar says where someone is as they read, and a check stands by each verse that counts as read. When they go, it
 * offers to log those (picture 07).
 */
export function ReaderScreen({ at, visit }: { at: VerseRef; visit: Visit }) {
  const styles = useStyles();
  const router = useRouter();
  const insets = useScreenInsets();
  const column = useWebColumn('reading');
  const { quran, failed, retry } = useQuran();
  const { looks } = useLooks();
  const ways = useQuranWays();
  const { data } = useQuranKept(ways.kept);
  // Signed in or not, the pages under /open never show it, not even what is still in memory
  const kept = ways.kept ? data : undefined;
  const mark = useOfflineMutation(markVerse);
  const write = useOfflineMutation(noteVerse);
  const waiting = useDelayed(!quran && !failed);
  const opened = indexOf(isVerse(at) ? at : { surah: 1, verse: 1 });
  const [top, setTop] = useState(opened);
  const flow = useSheetFlow<Sheets>();
  const { show, is } = flow;
  const [chosen, setChosen] = useState<VerseRef>(verseAt(opened));
  const [note, setNote] = useState<{ verse: VerseRef; number: number; count: number } | null>(null);
  const [read, setRead] = useState<readonly Run[]>([]);
  const { reading } = visit;
  const mode: Mode = looks.translated ? 'verses' : 'pages';

  const view = useRef<readonly Part[]>([]);
  const onSeen = useCallback((first: number) => setTop(first), []);
  const { moveOn } = useWatch({ visit, opened, view, mode, quran, resting: flow.open !== null || flow.swapping });

  const onVerse = useCallback(
    (ref: VerseRef) => {
      setChosen(ref);
      show('verse');
    },
    [show]
  );
  const onNote = useCallback(
    (verse: VerseRef, number: number, count: number) => {
      setNote({ verse, number, count });
      show('footnote');
    },
    [show]
  );
  const marked = useMemo<ReadonlySet<string>>(() => new Set(kept?.marks.map(refText)), [kept?.marks]);
  const open = is('verse') || is('write') || flow.swapping;
  const shown = useMemo<Shown | null>(() => quran && { quran, looks, mode, chosen: open ? chosen : null, marked, onVerse, onNote }, [quran, looks, mode, open, chosen, marked, onVerse, onNote]);
  // Another size or the Arabic alone lays everything out again: it begins anew at the verse that was at the top
  const [start, setStart] = useState({ verse: opened, key: 0 });
  const closeLooks = () => {
    setStart((s) => ({ verse: top, key: s.key + 1 }));
    flow.close();
  };

  // ── Leaving ──
  const leaving = useRef(false);
  const asked = useRef(0);
  const ask = useCallback(() => {
    const runs = reading.runs();
    if (!runs.length) return false;
    setRead(runs);
    asked.current = Date.now();
    show('read');
    return true;
  }, [reading, show]);
  const leave = useCallback(() => {
    leaving.current = ask();
    if (!leaving.current) goBackOr(ways.home);
  }, [ask, ways.home]);
  const letGo = () => {
    visit.settle();
    flow.close();
  };
  // Android's Back means "leave", also on the sheet, however soon it comes: that is no answer, and the next screen offers it.
  // So does whatever closes it before anyone has read it, like a double press on the page's own Back
  const closed = () => (Date.now() - asked.current < TOO_SOON_MS || !leaving.current ? flow.close() : letGo());
  const onClosed = () => {
    flow.onClosed();
    if (!leaving.current) return;
    leaving.current = false;
    goBackOr(ways.home);
  };
  // Android's own Back asks too. A swipe or a browser's Back goes at once, and is asked at the foot of the next screen (useVisit)
  useFocusEffect(
    useCallback(() => {
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        leave();
        return true;
      });
      return () => back.remove();
    }, [leave])
  );

  const place = verseAt(top);
  const written = kept?.notes.find((n) => refText(n) === refText(chosen))?.text ?? '';
  return (
    <ReadingContext.Provider value={ways.kept ? reading : null}>
      <View style={styles.screen}>
        <QuranBar
          title={surahOf(place.surah)!.name}
          caption={placeWords(top)}
          onBack={leave}
          onTitle={() => router.push(ways.choose)}
          titleHint="Choose another place"
          end={<IconButton icon="settings" label="How it looks" disabled={!quran} onPress={() => show('looks')} />}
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
              <VerseList key={`${start.key} ${mode}`} shown={shown} start={start.verse} onSeen={onSeen} view={view} bottomInset={insets.bottom + (ways.kept ? SO_FAR_ROOM : 0)} />
            </View>
            {ways.kept ? <ReadSoFar reading={reading} bottom={insets.bottom + 8} onPress={ask} /> : null}
            <VerseSheet
              visible={is('verse')}
              verse={chosen}
              quran={quran}
              marked={marked.has(refText(chosen))}
              noted={!!written}
              onMark={ways.kept ? (on) => mark.mutate({ ...chosen, on, date: today() }, { toast: { message: on ? `${verseName(chosen)} bookmarked` : 'Bookmark taken off', action: 'Undo', onAction: () => mark.mutate({ ...chosen, on: !on, date: today() }) } }) : undefined}
              onWrite={ways.kept ? () => flow.swap('write') : undefined}
              onReadTo={ways.kept ? () => reading.upTo(indexOf(chosen)) : undefined}
              onClose={flow.close}
              onClosed={flow.onClosed}
            />
            <NoteSheet
              visible={is('write')}
              verse={chosen}
              quran={quran}
              written={written}
              onSave={(text) => {
                flow.close();
                if (text === written) return;
                const undo = { action: 'Undo', onAction: () => write.mutate({ ...chosen, text: written, date: today() }) };
                write.mutate({ ...chosen, text, date: today() }, { toast: { message: text ? 'Note saved' : 'Note deleted', ...(text ? null : undo) } });
              }}
              onClose={flow.close}
              onClosed={flow.onClosed}
            />
            <FootnoteSheet visible={is('footnote')} note={note} quran={quran} onClose={flow.close} />
            <LooksSheet visible={is('looks')} onClose={closeLooks} quran={quran} verse={place} />
            <ReadSheet
              visible={is('read')}
              read={read}
              quran={quran}
              onLog={(runs, how) => {
                logReading(runs, how, visit.settle(runs));
                moveOn(runs.at(-1)!.to);
                flow.close();
              }}
              onNo={letGo}
              onClose={closed}
              onBack={flow.close}
              onClosed={onClosed}
            />
          </>
        ) : (
          <View style={styles.waiting}>{waiting ? <Loader label="Opening the Quran" /> : null}</View>
        )}
      </View>
    </ReadingContext.Provider>
  );
}

/** Nobody has read a question and said no to it in this time. */
const TOO_SOON_MS = 900;

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.colors.canvas },
  list: { flex: 1 },
  wide: { alignSelf: 'center', width: '100%', maxWidth: 680 },
  pad: { padding: t.space[5] },
  waiting: { flex: 1, alignItems: 'center', justifyContent: 'center' },
}));
