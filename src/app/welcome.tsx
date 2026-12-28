import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Enter } from '@/components/motion/Enter';
import { Button } from '@/components/ui/Button';
import { Dots } from '@/components/ui/Dots';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { LinkButton } from '@/components/ui/TextLink';
import { useAuthFrame } from '@/components/layout/auth-frame';
import { useScreenInsets } from '@/components/layout/screen-insets';
import { Logo } from '@/components/ui/Logo';
import { PAGES as pages, type WelcomePage } from '@/features/welcome/pages';
import { Quote } from '@/features/welcome/ui/Quote';
import { welcomeFlag } from '@/services/flags';
import { makeStyles, useTheme } from '@/theme';

// Each page's picture takes the room its words and the buttons leave: this tall where there's plenty,
// down to ART_MIN on a short window (a phone browser with its bars showing). With less than that a
// page with a quote leaves its picture out; the others keep it. Past that the page's words scroll,
// over buttons that stay in place.
const ART_MAX = 200;
const ART_MIN = 112;
// Before the first measure: close enough that nothing jumps at the usual text size
const WORDS_GUESS = 190;
const FOOT_GUESS = 190;
// With less room than this between Skip and the buttons (a phone on its side), all of it scrolls instead
const PAGE_ROOM_MIN = 220;

/** Screens 03, 04 and 05: the opening pages, then create an account or sign in. */
export default function Welcome() {
  const styles = useStyles();
  const theme = useTheme();
  const insets = useScreenInsets();
  const { width, height } = useWindowDimensions();
  // A wide web window shows the pages in a centred card (auth-frame.web.ts)
  const frame = useAuthFrame();
  const scroller = useRef<ScrollView>(null);
  const whole = useRef<ScrollView>(null);
  const [page, setPage] = useState(0);
  const [story, setStory] = useState(false);
  // Each page's words and the foot, measured, so its art gets exactly what's left at any text size
  const [wordHeights, setWordHeights] = useState<Record<number, number>>({});
  // The tallest it has been at this width: the last page's buttons can be a line shorter with large text,
  // and the pages shouldn't change shape under the reader for that
  const [foot, setFoot] = useState<{ width: number; height: number } | null>(null);
  const footHeight = foot?.height ?? FOOT_GUESS;
  const artHeight = (i: number): number => {
    if (frame) return pages[i]!.quote ? ART_MIN : ART_MAX;
    const room = height - insets.top - theme.size.targetMin - footHeight - (wordHeights[i] ?? WORDS_GUESS) - theme.space[6] - theme.space[4];
    if (room < ART_MIN && !pages[i]!.artMatters) return 0;
    return Math.round(Math.max(ART_MIN, Math.min(ART_MAX, room)));
  };

  const pinned = !frame && height - insets.top - theme.size.targetMin - footHeight >= PAGE_ROOM_MIN;

  const last = pages.length - 1;
  // A window narrowed from the web card mid-way, or a phone turned, keeps its page. Only then:
  // setting it with every page would jump there and cut the slide short
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const startAt = useMemo(() => ({ x: page * width, y: 0 }), [width, frame === null]);

  // On the web the dots follow the scroll; while a button is moving the pages they already show where it's going
  const heading = useRef<number | null>(null);
  const goTo = (index: number) => {
    // With Reduce Motion the pages jump, and no scroll ends to clear it
    heading.current = theme.reduceMotion ? null : index;
    scroller.current?.scrollTo({ x: index * width, animated: !theme.reduceMotion });
    // In a short window the page was scrolled down to its buttons: the next one starts at its top
    whole.current?.scrollTo({ y: 0, animated: false });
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
      <View style={[styles.column, pinned && styles.pinned, frame?.column, frame?.card, frame && styles.card]}>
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
            <Enter index={0} style={[styles.art, { minHeight: artHeight(page) }]}>
              {pages[page]!.art(artHeight(page), true)}
            </Enter>
            <Enter index={1} style={styles.words}>
              <Words of={pages[page]!} live onStory={() => setStory(true)} />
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
            contentOffset={startAt}
            style={[styles.pager, pinned && styles.pinned]}
            // A slider role needs a value the web can't give it here; the dots and buttons say where you are
            accessibilityRole={Platform.OS === 'web' ? undefined : 'adjustable'}
          >
            {pages.map((p, i) => {
              const inside = (
                <>
                  {artHeight(i) > 0 ? (
                    <Enter index={0} style={[styles.art, { minHeight: artHeight(i) }]}>
                      {p.art(artHeight(i), i === page)}
                    </Enter>
                  ) : null}
                  <Enter index={1} style={styles.words}>
                    <View
                      style={styles.words}
                      onLayout={(e) => {
                        const tall = Math.ceil(e.nativeEvent.layout.height);
                        setWordHeights((was) => (was[i] === tall ? was : { ...was, [i]: tall }));
                      }}
                    >
                      <Words of={p} live={i === page} onStory={() => setStory(true)} />
                    </View>
                  </Enter>
                </>
              );
              return (
                <View key={p.title} style={[styles.pageFrame, { width }]} accessibilityElementsHidden={i !== page} importantForAccessibility={i === page ? 'auto' : 'no-hide-descendants'} {...(Platform.OS === 'web' ? { 'aria-hidden': i !== page } : null)}>
                  {pinned ? (
                    <ScrollView style={styles.pageScroll} contentContainerStyle={styles.page} alwaysBounceVertical={false} persistentScrollbar nestedScrollEnabled {...(Platform.OS === 'web' && i !== page ? { tabIndex: -1 } : null)}>
                      {inside}
                    </ScrollView>
                  ) : (
                    <View style={styles.page}>{inside}</View>
                  )}
                </View>
              );
            })}
          </ScrollView>
        )}

        <View style={[styles.footer, { paddingBottom: insets.bottom }, frame && styles.footerInCard]} onLayout={(e) => {
            const tall = Math.ceil(e.nativeEvent.layout.height);
            setFoot((was) => (was?.width === width && was.height >= tall ? was : { width, height: tall }));
          }}>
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
                {Platform.OS === 'web' ? 'Start on your phone' : 'Create account'}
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

  // Everything fits on an ordinary phone. With large text a page's words scroll and the buttons stay;
  // in a very short window the whole screen scrolls
  return (
    <>
      <ScrollView ref={whole} style={styles.screen} contentContainerStyle={[styles.scrollContent, pinned && styles.pinned, frame?.content]} alwaysBounceVertical={false}>
        {screen}
      </ScrollView>
      {pages[page]!.story ? (
        <Sheet visible={story} title={pages[page]!.story!.title} solid onClose={() => setStory(false)}>
          <Quote of={pages[page]!.story!.of} />
        </Sheet>
      ) : null}
    </>
  );
}

/** A page's title, its one idea, and the verse or hadith it rests on. */
function Words({ of: page, live, onStory }: { of: WelcomePage; live: boolean; onStory: () => void }) {
  const styles = useStyles();
  return (
    <>
      <Text variant="title1" accessibilityRole="header" align="center">
        {page.title}
      </Text>
      <Text color="inkMuted" align="center">
        {page.body}
      </Text>
      {page.quote ? (
        <View style={styles.quote}>
          <Quote of={page.quote} />
        </View>
      ) : null}
      {page.story ? <View style={styles.story}>{live ? <LinkButton onPress={onStory}>{page.story.label}</LinkButton> : null}</View> : null}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.colors.canvas },
  // Skip at the end of a row as high as its target
  nav: { minHeight: t.size.targetMin, paddingHorizontal: t.space[3], flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' },
  // Its pages are found by their distance from the left, also on a phone set to a right-to-left language
  pager: { flexGrow: 1, flexShrink: 0, direction: 'ltr' },
  column: { flexGrow: 1 },
  // Exactly the room there is, however long the words inside
  pinned: { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
  // As tall as the pager: on the web a paged view wraps each page, and its own height is only its words'
  pageFrame: Platform.OS === 'web' ? { flexGrow: 1, flexShrink: 1, minHeight: 0 } : { flexGrow: 1 },
  pageScroll: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  // The web card: the pages and buttons run to its edges with the card's own space-8 inset
  card: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', paddingHorizontal: 0, paddingTop: t.space[3], paddingBottom: t.space[8] },
  // Skip floats at the card's top end, so the art starts near the top of the card
  navInCard: { position: 'absolute', top: t.space[3], right: t.space[5], zIndex: 1, paddingHorizontal: 0 },
  pageInCard: { paddingHorizontal: t.space[8], paddingTop: t.space[12] },
  footerInCard: { paddingHorizontal: t.space[8], paddingTop: t.space[6] },
  // The art and the words sit together in the middle of the room there is
  page: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: t.space[6], gap: t.space[6] },
  art: { alignItems: 'center', justifyContent: 'center' },
  words: { gap: t.space[2] },
  quote: { paddingTop: t.space[3] },
  // Holds the link's place on a page out of view, where there is nothing to press
  story: { minHeight: t.size.targetMin, alignItems: 'center' },
  footer: { paddingTop: t.space[4], paddingHorizontal: t.space[5], gap: t.space[3] },
  dots: { paddingBottom: t.space[2] },
}));
