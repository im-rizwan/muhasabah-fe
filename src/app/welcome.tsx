import { router } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import { Platform, ScrollView, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Enter } from '@/components/motion/Enter';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dots } from '@/components/ui/Dots';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Motif } from '@/components/ui/Motif';
import { RhythmCalendar, type PresenceLevel } from '@/components/ui/RhythmCalendar';
import { Text } from '@/components/ui/Text';
import { useAuthFrame } from '@/components/layout/auth-frame';
import { useScreenInsets } from '@/components/layout/screen-insets';
import { Logo } from '@/components/ui/Logo';
import { welcomeFlag } from '@/services/flags';
import { makeStyles, useTheme } from '@/theme';

// Screens 03–05: hero area 340 tall; the day motif 220 tall; the calendar at most 300 wide.
const HERO_HEIGHT = 340;
// In the web card the art keeps its size and loses the phone's empty band around it
const HERO_HEIGHT_IN_CARD = 272;
const MOTIF_HEIGHT = 220;
const CALENDAR_MAX = 300;
// Screen 04: 48pt soft circles, labels 6 below.
const TILE_ICON = 48;
const TILE_GAP = 6;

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

// Screen 05's sample season: nine weeks, the last few days still ahead.
const SAMPLE_SEASON: (PresenceLevel | null)[] = [
  2, 3, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 2, 3, 4, 2, 2, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 2, 2, 3, 2, 1, 2, 2, 3, 4, 3, 2, 2, 1, 1,
  2, 3, 2, 2, 3, 2, 2, 3, 3, 4, 2, 1, 2, 3, 2, null, null, null, null, null,
];

interface Page {
  hero: ReactNode;
  title: string;
  body: string;
}

/** Screens 03, 04 and 05: three welcome pages, then create an account or sign in. */
export default function Welcome() {
  const styles = useStyles();
  const theme = useTheme();
  const insets = useScreenInsets();
  const { width } = useWindowDimensions();
  // A wide web window shows the pages in a centred card (auth-frame.web.ts)
  const frame = useAuthFrame();
  const scroller = useRef<ScrollView>(null);
  const [page, setPage] = useState(0);

  const pages: Page[] = [
    {
      hero: <Motif variant="day" align="center" height={MOTIF_HEIGHT} />,
      title: 'A quiet place to return to yourself',
      body: 'Muhasabah means holding yourself to account, gently. Log your day, reflect on it, and begin again whenever you need to.',
    },
    {
      hero: (
        <Card overline="What you can keep track of">
          <View style={styles.grid}>
            {TRACKING.map((t) => (
              <View key={t.label} style={styles.tile}>
                <View style={styles.tileIcon}>
                  <Icon name={t.icon} color="accentInk" />
                </View>
                <Text variant="caption">{t.label}</Text>
              </View>
            ))}
          </View>
          <Text variant="caption" color="inkMuted" align="center">
            Plus skills, nutrition, fitrah, tasks and your intentions
          </Text>
        </Card>
      ),
      title: 'Your worship, learning and health, together',
      body: 'Choose what matters to you and log it in a tap. Add your own types, places and skills as you go.',
    },
    {
      hero: (
        <View style={styles.calendar}>
          <RhythmCalendar overline="Your rhythm" title="This season" summary="You showed up 41 days." levels={SAMPLE_SEASON} />
        </View>
      ),
      title: 'Mercy, not streaks',
      body: 'Miss a day? Simply return. Nothing resets, nothing is ranked, and nothing is shared unless you choose.',
    },
  ];
  const last = pages.length - 1;

  const goTo = (index: number) => {
    scroller.current?.scrollTo({ x: index * width, animated: !theme.reduceMotion });
    setPage(index);
  };

  const onScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    setPage(Math.round(e.nativeEvent.contentOffset.x / width));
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
            <Enter index={0} style={[styles.hero, styles.heroInCard]}>
              <View style={styles.heroInner}>{pages[page]!.hero}</View>
            </Enter>
            <Enter index={1} style={styles.words}>
              <Text variant="title1" accessibilityRole="header">
                {pages[page]!.title}
              </Text>
              <Text color="inkMuted">{pages[page]!.body}</Text>
            </Enter>
          </View>
        ) : (
          <ScrollView
            ref={scroller}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={onScrollEnd}
            // A window narrowed from the web card mid-way keeps its page
            contentOffset={{ x: page * width, y: 0 }}
            style={styles.pager}
            // A slider role needs a value the web can't give it here; the dots and buttons say where you are
            accessibilityRole={Platform.OS === 'web' ? undefined : 'adjustable'}
          >
            {pages.map((p, i) => (
              <View key={p.title} style={[styles.page, { width }]} accessibilityElementsHidden={i !== page} importantForAccessibility={i === page ? 'auto' : 'no-hide-descendants'} {...(Platform.OS === 'web' ? { 'aria-hidden': i !== page } : null)}>
                <Enter index={0} style={styles.hero}>
                  <View style={styles.heroInner}>{p.hero}</View>
                </Enter>
                <Enter index={1} style={styles.words}>
                  <Text variant="title1" accessibilityRole="header">
                    {p.title}
                  </Text>
                  <Text color="inkMuted">{p.body}</Text>
                </Enter>
              </View>
            ))}
          </ScrollView>
        )}

        <View style={[styles.footer, { paddingBottom: insets.bottom }, frame && styles.footerInCard]}>
          <View style={styles.dots}>
            <Dots count={pages.length} current={page} label={`Page ${page + 1} of ${pages.length}`} onCard={!!frame} />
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

  // The web card scrolls with the window when the window is short; the phone screen doesn't scroll
  return frame ? (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.scrollContent, frame.content]}>
      {screen}
    </ScrollView>
  ) : (
    <View style={styles.screen}>{screen}</View>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.colors.canvas },
  // Nav reserves 102pt in the pictures (54 + a 48pt row), Skip at the end
  nav: { minHeight: t.size.targetMin, paddingHorizontal: t.space[3], flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' },
  pager: { flex: 1 },
  column: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  // The web card: the pages and buttons run to its edges with the card's own space-8 inset
  card: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', paddingHorizontal: 0, paddingTop: t.space[3], paddingBottom: t.space[8] },
  // Skip floats at the card's top end, so the art starts near the top of the card
  navInCard: { position: 'absolute', top: t.space[3], right: t.space[5], zIndex: 1, paddingHorizontal: 0 },
  pageInCard: { paddingHorizontal: t.space[8], paddingTop: t.space[10] },
  heroInCard: { height: HERO_HEIGHT_IN_CARD },
  footerInCard: { paddingHorizontal: t.space[8], paddingTop: t.space[6] },
  page: { paddingTop: t.space[2], paddingHorizontal: t.space[5], gap: t.space[8] },
  hero: { height: HERO_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  heroInner: { width: '100%', alignItems: 'center' },
  calendar: { width: '100%', maxWidth: CALENDAR_MAX },
  words: { gap: t.space[2] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: t.space[5] },
  tile: { width: '25%', alignItems: 'center', gap: TILE_GAP, paddingHorizontal: t.space[1] },
  tileIcon: {
    width: TILE_ICON,
    height: TILE_ICON,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { paddingTop: t.space[4], paddingHorizontal: t.space[5], gap: t.space[3] },
  dots: { paddingBottom: t.space[2] },
}));
