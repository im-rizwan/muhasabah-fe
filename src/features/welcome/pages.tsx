import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { CheckRow } from '@/components/ui/CheckRow';
import { Icon } from '@/components/ui/Icon';
import { Motif } from '@/components/ui/Motif';
import { RhythmCell, type PresenceLevel } from '@/components/ui/RhythmCalendar';
import { Text } from '@/components/ui/Text';
import { PRIVACY } from '@/features/privacy/words';
import { makeStyles, size as sizes } from '@/theme';
import { BILAL, CHEERFUL_FACE, HASHR_18, ZUMAR_53, type Sacred } from './sacred';

/**
 * The opening pages (screens 03 to 05, rewritten): what the word means and
 * why it matters, small things kept, the whole day in one place, what happens
 * on a hard day, looking back, and who can read it. Six short pages for someone who has never
 * heard of the app. Each has one idea, and at most one quote.
 */
export interface WelcomePage {
  title: string;
  body: string;
  quote?: Sacred;
  /** A longer hadith for whoever wants it, behind a link. */
  story?: { label: string; title: string; of: Sacred };
  /**
   * The picture, drawn at the height left for it. `live` is false on a page
   * out of view, so nothing there can be pressed or reached by keyboard.
   */
  art: (height: number, live: boolean) => ReactNode;
  /** The picture is part of the point, so it always shows. */
  artMatters?: boolean;
}

export const PAGES: WelcomePage[] = [
  {
    art: (height) => <Motif variant="day" align="center" height={height} />,
    title: 'A quiet place to return to yourself',
    body: 'Muhasabah means taking account of yourself: a few honest minutes with your day, before it slips by.',
    quote: HASHR_18,
  },
  {
    art: (height) => <Motif variant="dawn" align="center" height={height} />,
    title: 'Start small, and keep it',
    body: 'Begin with one to three things you could keep even on a hard day. Add more when you’re ready.',
    quote: CHEERFUL_FACE,
    story: { label: 'Read what Bilāl kept up', title: 'What Bilāl kept up', of: BILAL },
  },
  {
    art: (_, live) => <TryIt live={live} />,
    artMatters: true,
    title: 'Your whole day, in one place',
    body: 'Prayers, Quran, adhkar, study, sleep, even the groceries. Plan it once and tick it off. Try one now.',
  },
  {
    art: (height) => <Motif variant="return" align="center" height={height} />,
    title: 'It’s never too late to turn back',
    body: 'Hard days will come. Miss one and nothing here resets: no streak is lost, nobody is ranked, and you can begin again at any hour.',
    quote: ZUMAR_53,
  },
  {
    art: (height) => <Season height={height} />,
    artMatters: true,
    title: 'See how far you’ve come',
    body: 'Your record starts on day one, so there’s nothing to catch up on. From then on, see what’s going well and one thing to try next. No feed, no followers.',
  },
  // Last, because Skip lands here too: nobody makes an account without having seen it
  {
    art: () => <OnlyYours />,
    artMatters: true,
    title: PRIVACY.title,
    body: PRIVACY.promise,
  },
];

const TRIES = [
  { id: 'fajr', title: 'Fajr', note: 'Prayer' },
  { id: 'quran', title: 'Quran', note: '1 page' },
  { id: 'groceries', title: 'Buy the groceries', note: 'Task' },
];

/** Three rows that tick, as they do on Today. Nothing is saved: it is only to feel it. */
function TryIt({ live }: { live: boolean }) {
  const styles = useStyles();
  const [done, setDone] = useState<string[]>([]);
  return (
    <View style={styles.card} accessibilityRole="list" accessibilityLabel="Try it">
      {TRIES.map((row, i) => {
        const on = done.includes(row.id);
        return (
          <CheckRow
            key={row.id}
            state={on ? 'done' : 'open'}
            markLabel={`${row.title}: ${on ? 'Done' : 'To do'}`}
            onMark={live ? () => setDone(on ? done.filter((id) => id !== row.id) : [...done, row.id]) : undefined}
            divider={i > 0}
          >
            <View style={styles.rowWords}>
              <Text color={on ? 'inkMuted' : undefined}>{row.title}</Text>
              <Text variant="caption" color="inkMuted">
                {row.note}
              </Text>
            </View>
          </CheckRow>
        );
      })}
    </View>
  );
}

// The sample season: seven days down, 6 apart, squares up to this size
const CELL_MAX = 24;
const CELL_GAP = 6;
const DAYS_IN_WEEK = 7;

// Nine weeks, the last few days still ahead.
const SAMPLE_SEASON: (PresenceLevel | null)[] = [
  2, 3, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 2, 3, 4, 2, 2, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 2, 2, 3, 2, 1, 2, 2, 3, 4, 3, 2, 2, 1, 1,
  2, 3, 2, 2, 3, 2, 2, 3, 3, 4, 2, 1, 2, 3, 2, null, null, null, null, null,
];

/** A season of soft squares, some days fuller than others. A picture, not data, so it says nothing to a screen reader. */
function Season({ height }: { height: number }) {
  const styles = useStyles();
  const cell = Math.min(CELL_MAX, Math.floor((height - CELL_GAP * (DAYS_IN_WEEK - 1)) / DAYS_IN_WEEK));
  const weeks = SAMPLE_SEASON.length / DAYS_IN_WEEK;
  return (
    <View style={styles.season} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      {Array.from({ length: weeks }, (_, w) => (
        <View key={w} style={styles.week}>
          {SAMPLE_SEASON.slice(w * DAYS_IN_WEEK, (w + 1) * DAYS_IN_WEEK).map((level, d) => (
            <RhythmCell key={d} level={level} size={cell} />
          ))}
        </View>
      ))}
    </View>
  );
}

// The locked entry: as many bars as a line of words, so it reads as one that can't be read
const LOCKED_BARS = [44, 20, 64, 32, 52];
const BAR_HEIGHT = 10;

/** One entry as its owner sees it, and the same one as it reaches us. */
function OnlyYours() {
  const styles = useStyles();
  return (
    <View style={styles.pair} accessible accessibilityRole="image" accessibilityLabel="You see: Fajr, prayed on time. We see: a locked box.">
      <Text variant="caption" color="inkMuted">
        What you see
      </Text>
      <View style={[styles.card, styles.entry]}>
        <Icon name="check" size={sizes.iconSm} color="accent" />
        <Text style={styles.rowWords}>Fajr</Text>
        <Text variant="caption" color="inkMuted">
          On time
        </Text>
      </View>
      <Text variant="caption" color="inkMuted" style={styles.second}>
        What we see
      </Text>
      <View style={[styles.card, styles.entry]}>
        <Icon name="lock" size={sizes.iconSm} color="inkMuted" />
        {LOCKED_BARS.map((width, i) => (
          <View key={i} style={[styles.bar, { width }]} />
        ))}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  pair: { alignSelf: 'stretch', gap: t.space[1] },
  entry: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size.targetMin, paddingHorizontal: t.space[4], paddingVertical: t.space[3] },
  second: { paddingTop: t.space[2] },
  bar: { height: BAR_HEIGHT, flexShrink: 1, borderRadius: t.radius.xs, backgroundColor: t.colors.line },
  card: { alignSelf: 'stretch', backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md, overflow: 'hidden' },
  rowWords: { flex: 1, minWidth: 0 },
  season: { flexDirection: 'row', gap: CELL_GAP },
  week: { gap: CELL_GAP },
}));
