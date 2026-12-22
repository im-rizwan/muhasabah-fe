import { router } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import { Platform, ScrollView, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Enter } from '@/components/motion/Enter';
import { Button } from '@/components/ui/Button';
import { Dots } from '@/components/ui/Dots';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Motif } from '@/components/ui/Motif';
import { RhythmCell, type PresenceLevel } from '@/components/ui/RhythmCalendar';
import { Text } from '@/components/ui/Text';
import { useAuthFrame } from '@/components/layout/auth-frame';
import { useScreenInsets } from '@/components/layout/screen-insets';
import { Logo } from '@/components/ui/Logo';
import { welcomeFlag } from '@/services/flags';
import { makeStyles, useTheme } from '@/theme';

// The art takes the room the words and buttons leave it: this tall where there's plenty, down to
// ART_MIN on a short window (a phone browser with its bars showing). Under that the page scrolls,
// so the words are never cut off.
const ART_MAX = 220;
const ART_MIN = 128;
// The areas' circles: 48 with a label under each, two rows of four; smaller where the art is short
const TILE = 48;
const TILE_SMALL = 38;
const TILE_GAP = 6;
const TILES_ROOMY_FROM = 180;
const GRID_MAX = 340;
// The sample season: seven days down, 6 apart, squares up to this size
const CELL_MAX = 24;
const CELL_GAP = 6;
const DAYS_IN_WEEK = 7;

// Before the first measure: close enough that nothing jumps at the usual text size
const WORDS_GUESS = 190;
const FOOT_GUESS = 190;

const TRACKING: { icon: IconName; label: string }[] = [
  { icon: 'salah', label: 'Salah' },
  { icon: 'quran', label: 'Quran' },
  { icon: 'dhikr', label: 'Dhikr' },
  { icon: 'fasting', label: 'Fasting' },
  { icon: 'charity', label: 'Charity' },
  { icon: 'learn', label: 'Study' },
  { icon: 'fitness', label: 'Fitness' },
  { icon: 'sleep', label: 'Sleep' },
];

// A sample season: nine weeks, the last few days still ahead.
const SAMPLE_SEASON: (PresenceLevel | null)[] = [
  2, 3, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 2, 3, 4, 2, 2, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 2, 2, 3, 2, 1, 2, 2, 3, 4, 3, 2, 2, 1, 1,
  2, 3, 2, 2, 3, 2, 2, 3, 3, 4, 2, 1, 2, 3, 2, null, null, null, null, null,
];

interface Page {
  art: (height: number) => ReactNode;
  title: string;
  body: string;
}

const PAGES: Page[] = [
  {
    art: (height) => <Motif variant="day" align="center" height={height} />,
    title: 'A quiet place to return to yourself',
    body: 'Muhasabah means holding yourself to account, gently. Log your day, reflect on it, and begin again whenever you need to.',
  },
  {
    art: (height) => <Areas height={height} />,
    title: 'Your worship, learning and health, together',
    body: 'Choose what matters to you and log it in a tap. Add your own types, places and skills as you go.',
  },
  {
    art: (height) => <Season height={height} />,
    title: 'Mercy, not streaks',
    body: 'Miss a day? Simply return. Nothing resets, nothing is ranked, and nothing is shared unless you choose.',
  },
];

/** What you can keep track of: eight circles, named. */
function Areas({ height }: { height: number }) {
  const styles = useStyles();
  const tile = height >= TILES_ROOMY_FROM ? TILE : TILE_SMALL;
  return (
    <View style={styles.grid}>
      {TRACKING.map((t) => (
        <View key={t.label} style={styles.tile}>
          <View style={[styles.tileIcon, { width: tile, height: tile }]}>
            <Icon name={t.icon} color="accentInk" size={tile / 2} />
          </View>
          <Text variant="caption" align="center">
            {t.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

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

/** Screens 03, 04 and 05: three welcome pages, then create an account or sign in. */
export default function Welcome() {
  const styles = useStyles();
  const theme = useTheme();
  const insets = useScreenInsets();
  const { width, height } = useWindowDimensions();
  // A wide web window shows the pages in a centred card (auth-frame.web.ts)
  const frame = useAuthFrame();
  const scroller = useRef<ScrollView>(null);
  const [page, setPage] = useState(0);
  // The tallest page's words and the foot, measured, so the art gets exactly what's left at any text size
  const [wordsHeight, setWordsHeight] = useState(WORDS_GUESS);
  const [footHeight, setFootHeight] = useState(FOOT_GUESS);
  const wordHeights = useRef<number[]>([]);
  const room = height - insets.top - theme.size.targetMin - footHeight - wordsHeight - theme.space[8] - theme.space[4];
  const artHeight = frame ? ART_MAX : Math.round(Math.max(ART_MIN, Math.min(ART_MAX, room)));

  const pages = PAGES;
  const last = pages.length - 1;

  // On the web the dots follow the scroll; while a button is moving the pages they already show where it's going
  const heading = useRef<number | null>(null);
  const goTo = (index: number) => {
    // With Reduce Motion the pages jump, and no scroll ends to clear it
    heading.current = theme.reduceMotion ? null : index;
    scroller.current?.scrollTo({ x: index * width, animated: !theme.reduceMotion });
    setPage(index);
  };

  const onScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const at = Math.round(e.nativeEvent.contentOffset.x / width);
    if (heading.current !== null && heading.current !== at) return;
    heading.current = null;
    setPage(at);
  };

  const leave = (to: '/register' | '/sign-in') => {
    welcomeFlag.markSeen().catch(() => undefined);
    router.replace(to);
  };

  const screen = (
    <>
      {frame?.logo ? <Logo size={28} /> : null}
      <View style={[styles.column, frame?.column, frame?.card, frame && styles.card]}>
        <View style={[styles.nav, { paddingTop: insets.top }, frame && styles.navInCard]}>
          {page < last ? (
            <Button variant="quiet" onPress={() => goTo(last)}>
              Skip
            </Button>
          ) : null}
        </View>

        {frame ? (
          // The web card shows one page at a time; Continue and Skip move between them (no swipe with a mouse)
          <View key={pages[page]!.title} style={[styles.page, styles.pageInCard]}>
            <Enter index={0} style={[styles.art, { height: artHeight }]}>
              {pages[page]!.art(artHeight)}
            </Enter>
            <Enter index={1} style={styles.words}>
              <Text variant="title1" accessibilityRole="header" align="center">
                {pages[page]!.title}
              </Text>
              <Text color="inkMuted" align="center">
                {pages[page]!.body}
              </Text>
            </Enter>
          </View>
        ) : (
          <ScrollView
            ref={scroller}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={onScrollEnd}
            onScrollBeginDrag={() => {
              heading.current = null;
            }}
            // The web has no momentum event for a swipe, so the dots follow the scroll itself
            onScroll={Platform.OS === 'web' ? onScrollEnd : undefined}
            scrollEventThrottle={64}
            // A window narrowed from the web card mid-way keeps its page
            contentOffset={{ x: page * width, y: 0 }}
            style={styles.pager}
            // A slider role needs a value the web can't give it here; the dots and buttons say where you are
            accessibilityRole={Platform.OS === 'web' ? undefined : 'adjustable'}
          >
            {pages.map((p, i) => (
              <View key={p.title} style={[styles.page, { width }]} accessibilityElementsHidden={i !== page} importantForAccessibility={i === page ? 'auto' : 'no-hide-descendants'} {...(Platform.OS === 'web' ? { 'aria-hidden': i !== page } : null)}>
                <Enter index={0} style={[styles.art, { height: artHeight }]}>
                  {p.art(artHeight)}
                </Enter>
                <Enter index={1} style={styles.words}>
                  <View
                    style={styles.words}
                    onLayout={(e) => {
                      wordHeights.current[i] = Math.ceil(e.nativeEvent.layout.height);
                      setWordsHeight(Math.max(...wordHeights.current.filter(Number.isFinite)));
                    }}
                  >
                    <Text variant="title1" accessibilityRole="header" align="center">
                      {p.title}
                    </Text>
                    <Text color="inkMuted" align="center">
                      {p.body}
                    </Text>
                  </View>
                </Enter>
              </View>
            ))}
          </ScrollView>
        )}

        <View style={[styles.footer, { paddingBottom: insets.bottom }, frame && styles.footerInCard]} onLayout={(e) => setFootHeight(Math.ceil(e.nativeEvent.layout.height))}>
          <View style={styles.dots}>
            <Dots count={pages.length} current={page} label={`Page ${page + 1} of ${pages.length}`} />
          </View>
          {page < last ? (
            <>
              <Button variant="primary" size="lg" block onPress={() => goTo(page + 1)}>
                Continue
              </Button>
              <Button variant="quiet" size="lg" block onPress={() => leave('/sign-in')}>
                I already have an account
              </Button>
            </>
          ) : (
            <>
              <Button variant="primary" size="lg" block onPress={() => leave('/register')}>
                Create account
              </Button>
              <Button size="lg" block onPress={() => leave('/sign-in')}>
                Sign in
              </Button>
            </>
          )}
        </View>
      </View>
    </>
  );

  // Everything fits on an ordinary phone; in a short window, or with very large text, the page scrolls
  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.scrollContent, frame?.content]} alwaysBounceVertical={false}>
      {screen}
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.colors.canvas },
  // Skip at the end of a row as high as its target
  nav: { minHeight: t.size.targetMin, paddingHorizontal: t.space[3], flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' },
  pager: { flexGrow: 1, flexShrink: 0 },
  column: { flexGrow: 1 },
  scrollContent: { flexGrow: 1 },
  // The web card: the pages and buttons run to its edges with the card's own space-8 inset
  card: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', paddingHorizontal: 0, paddingTop: t.space[3], paddingBottom: t.space[8] },
  // Skip floats at the card's top end, so the art starts near the top of the card
  navInCard: { position: 'absolute', top: t.space[3], right: t.space[5], zIndex: 1, paddingHorizontal: 0 },
  pageInCard: { paddingHorizontal: t.space[8], paddingTop: t.space[12] },
  footerInCard: { paddingHorizontal: t.space[8], paddingTop: t.space[6] },
  // The art and the words sit together in the middle of the room there is
  page: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: t.space[6], gap: t.space[8] },
  art: { alignItems: 'center', justifyContent: 'center' },
  words: { gap: t.space[2] },
  grid: { width: '100%', maxWidth: GRID_MAX, flexDirection: 'row', flexWrap: 'wrap', rowGap: t.space[5] },
  tile: { width: '25%', alignItems: 'center', gap: TILE_GAP },
  tileIcon: { borderRadius: t.radius.full, backgroundColor: t.colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  season: { flexDirection: 'row', gap: CELL_GAP },
  week: { gap: CELL_GAP },
  footer: { paddingTop: t.space[4], paddingHorizontal: t.space[5], gap: t.space[3] },
  dots: { paddingBottom: t.space[2] },
}));
