import { usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Text } from '@/components/ui/Text';
import { useToastStore } from '@/components/ui/Toast';
import { useToastPlacement } from '@/components/ui/toast-placement';
import { TABS } from '@/components/layout/tabs';
import { keep } from '@/ledger/here';
import { useQuran } from '@/quran/useQuran';
import { makeStyles } from '@/theme';
import { dayWords, logReading, runsWords } from '../readings';
import type { Run } from '../reading';
import { READING } from '../useReading';
import { offerOf, useWaiting, waiting } from '../waiting';
import { ReadSheet } from './ReadSheet';

/** Pages with room at their foot: the tabs, and those of the Quran around the reader. */
const PAGES: readonly string[] = [...TABS.map((t) => `/${t.id}`), '/quran/choose', '/quran/bookmarks', '/quran/search'];

/**
 * "You read Al-Mulk 1 to 12. Log it" at the foot of the next page, when the
 * reader was left without the question: by a swipe or the browser's Back, or
 * because the app was closed. It stays until it's answered, and one press
 * answers it. A press on its words opens the sheet, to change the verses.
 */
export function ReadingOffer() {
  const open = keep.state((s) => s.standing === 'open');
  const path = usePathname();
  const offer = useWaiting((s) => s.waiting.length > 0 && !!offerOf(s));
  useEffect(() => {
    if (!open) return undefined;
    void waiting.load();
    const back = AppState.addEventListener('change', (next) => next === 'active' && void waiting.load());
    return () => back.remove();
  }, [open]);
  return offer && PAGES.includes(path) ? <Offer /> : null;
}

function Offer() {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const placement = useToastPlacement();
  const anchor = useToastStore((s) => s.anchors.at(-1));
  // "Dhuhr logged" stands in the same place for a moment
  const busy = useToastStore((s) => s.current !== null);
  const all = useWaiting();
  const [sheet, setSheet] = useState(false);
  const { quran } = useQuran();
  const [offer] = useState(() => offerOf(all));
  const now = offerOf(all) ?? offer;
  if (!now) return null;
  const { runs, ids, day } = now;
  const log = (read: readonly Run[], how: string) => {
    setSheet(false);
    void waiting.done(ids);
    logReading(read, how, day);
  };
  const no = () => {
    setSheet(false);
    void waiting.done(ids);
  };
  const words = `You read ${runsWords(runs)}${dayWords(day)}`;
  return (
    <>
      {busy || sheet ? null : (
        <View pointerEvents="box-none" style={[styles.host, placement, { bottom: anchor?.bottom ?? placement?.bottom ?? insets.bottom + 16 }]}>
          <View role="group" accessibilityLabel={words} accessibilityLiveRegion="polite" style={styles.offer}>
            <Pressable accessibilityRole="button" accessibilityLabel={words} accessibilityHint="Changes the verses" onPress={() => setSheet(true)} style={styles.words}>
              <Icon name="quran" color="accent" />
              <View style={styles.text}>
                <Text weight={500}>{words}</Text>
                <Text variant="caption" color="inkMuted">
                  Press to change it
                </Text>
              </View>
            </Pressable>
            {/* A button stands at the top of its row by itself */}
            <View>
              <Button variant="primary" size="sm" onPress={() => log(runs, READING)}>
                Log it
              </Button>
            </View>
            <IconButton icon="close" label="Don’t log it" onPress={no} />
          </View>
        </View>
      )}
      <ReadSheet visible={sheet} read={runs} day={day} quran={quran} onLog={log} onNo={no} onClose={() => setSheet(false)} />
    </>
  );
}

const useStyles = makeStyles((t) => ({
  host: { position: 'absolute', left: t.space[4], right: t.space[4], alignItems: 'center' },
  offer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2],
    width: '100%',
    maxWidth: 480,
    paddingVertical: t.space[2],
    paddingLeft: t.space[4],
    paddingRight: t.space[1],
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.line,
    backgroundColor: t.colors.surfaceRaised,
    boxShadow: t.shadows.overlay,
  },
  words: { flex: 1, minHeight: t.size.targetMin, flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  text: { flex: 1 },
}));
