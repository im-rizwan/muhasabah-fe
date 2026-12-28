import { useRouter, type Href } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, ScrollView, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useScreenInsets } from '@/components/layout/screen-insets';
import { useWebColumn } from '@/components/layout/web-column';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Loader } from '@/components/ui/Loader';
import { PhoneOnly } from '@/components/ui/PhoneOnly';
import { Text } from '@/components/ui/Text';
import { EDIT_PROFILE_HREF, goBackOr } from '@/features/navigation';
import { useDelayed } from '@/features/shared/useDelayed';
import { useAuthStore } from '@/store/auth';
import { makeStyles, useTheme } from '@/theme';
import { howToTurn, inDegrees, inWords, type Turn } from '../direction';
import { useQibla, type QiblaNow } from '../useQibla';
import { Arch, Dial } from './Dial';

const TURN_TITLE: Record<Turn, string> = { right: 'Turn right', left: 'Turn left', facing: 'You’re facing the Qibla' };
const DEVICE = Platform.OS === 'web' ? 'browser' : 'phone';
const DIAL_MAX = 330;
const DIAL_MIN = 220;
/** Room for the words around the dial, at the usual text size. */
const WORDS = 400;
const CHECK = 44;
const EIGHT = 'M60 30C48 8 12 6 12 30s36 22 48 0 48-24 48 0-36 22-48 0z';

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const fromWords = (q: QiblaNow) => (q.looking && q.from === 'saved' ? `From ${q.city ?? 'your saved place'}, until your ${DEVICE} finds you` : q.from === 'here' ? 'From where you are' : q.from === 'saved' ? (q.city ? `From ${q.city}, your saved city` : 'From your saved place') : null);

/**
 * The Qibla (screens 14 to 18): a dial that turns with the phone, and the same in words. It shows a direction to turn
 * only from a compass it can trust; otherwise it says so and gives the direction in degrees and words.
 */
export function QiblaScreen({ out = '/today' }: { /** Where Close goes when there is nothing behind it. */ out?: Href }) {
  const styles = useStyles();
  const insets = useScreenInsets();
  const column = useWebColumn('reading');
  const q = useQibla();
  const { waiting } = q;
  const loader = useDelayed(waiting);
  const from = fromWords(q);

  // The words change while someone is turning: a screen reader hears it without looking for it
  const said = q.turn ? TURN_TITLE[q.turn] : q.compass === 'weak' ? WEAK_TITLE : null;
  useEffect(() => {
    if (said) AccessibilityInfo.announceForAccessibility(said);
  }, [said]);

  const withDial = q.bearing !== null && (q.compass === 'on' || q.compass === 'weak' || q.compass === 'starting');
  return (
    <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, { paddingTop: column.top ?? insets.top, paddingBottom: insets.bottom }, column.container]}>
      <View style={styles.bar}>
        <IconButton icon="close" label="Close" onPress={() => goBackOr(out)} />
        <View style={styles.barWords}>
          <Text variant="headline" accessibilityRole="header" align="center">
            Qibla
          </Text>
          {from && !waiting ? (
            <Text variant="caption" color="inkMuted" align="center">
              {from}
            </Text>
          ) : null}
        </View>
        <View style={styles.barEnd} />
      </View>
      {waiting ? (
        <View style={styles.waiting}>{loader ? <Loader label="Finding where you are" /> : null}</View>
      ) : withDial ? (
        <WithDial q={q} bearing={q.bearing!} />
      ) : (
        <InWords q={q} />
      )}
    </ScrollView>
  );
}

const WEAK_TITLE = 'The compass is weak here';

function WithDial({ q, bearing }: { q: QiblaNow; bearing: number }) {
  const styles = useStyles();
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const size = Math.max(DIAL_MIN, Math.min(DIAL_MAX, width - theme.space[5] * 2, height - WORDS));
  const weak = q.compass === 'weak';
  const title = weak ? WEAK_TITLE : q.turn ? TURN_TITLE[q.turn] : 'Hold the phone flat';
  const sub = weak
    ? 'Move away from metal, then turn your phone in a figure of eight'
    : q.turn === 'facing'
      ? 'Hold the phone flat'
      : q.turn
        ? 'Until the arch is at the top'
        : 'Turn it a little, so the compass can start';
  return (
    <>
      <View accessible accessibilityLabel={`${title}. ${q.turn && q.turn !== 'facing' ? `${q.left} degrees to go` : sub}`} style={styles.words}>
        <Text variant="title2" align="center">
          {title}
        </Text>
        <Text color="inkMuted" align="center">
          {sub}
        </Text>
      </View>
      <Dial heading={q.heading} bearing={q.turn ? bearing : null} facing={q.turn === 'facing'} size={size}>
        {weak ? (
          <Svg width={120} height={60} viewBox="0 0 120 60">
            <Path d={EIGHT} fill="none" stroke={theme.colors.accent} strokeWidth={2.5} />
          </Svg>
        ) : q.turn === 'facing' ? (
          <View style={styles.check}>
            <Icon name="check" color="onAccent" />
          </View>
        ) : q.turn ? (
          <>
            <Text variant="figure" maxFontSizeMultiplier={1.6} style={styles.left}>
              {q.left}°
            </Text>
            <Text variant="caption" color="inkMuted" maxFontSizeMultiplier={1.6}>
              to go
            </Text>
          </>
        ) : null}
      </Dial>
      <View style={styles.foot}>
        <Text variant="headline" align="center">
          {inDegrees(bearing)}, {inWords(bearing)}
        </Text>
        <Text variant="caption" color="inkMuted" align="center">
          {weak ? 'You can also use this direction with a map or another compass.' : 'Works without internet. Your place stays on this phone.'}
        </Text>
        {/* PROPOSED: Android's compass works from the saved city too, and someone may be travelling */}
        {q.from === 'saved' && (q.access === 'ask' || q.missed) ? (
          <Button variant="quiet" size="sm" style={styles.middle} onPress={q.useMyLocation}>
            Use my location
          </Button>
        ) : null}
      </View>
    </>
  );
}

/** Without a compass to follow: degrees and words, never a dial that doesn't move. */
function InWords({ q }: { q: QiblaNow }) {
  const styles = useStyles();
  const router = useRouter();
  const signedIn = useAuthStore((s) => s.status === 'signedIn');
  const ask = askFor(q);
  let words: ReactNode;
  if (q.bearing !== null) {
    words = (
      <>
        <Arch />
        <Text variant="display" align="center" style={styles.degrees}>
          {inDegrees(q.bearing)}
        </Text>
        <Text variant="title2" align="center">
          {capital(inWords(q.bearing))}
        </Text>
        <Text color="inkMuted" align="center">
          {howToTurn(q.bearing)}
        </Text>
      </>
    );
  } else if (q.near) {
    // PROPOSED (not drawn): so near the Kaaba that the place isn't known well enough
    words = (
      <>
        <Arch />
        <Text variant="title2" align="center">
          You’re close to the Kaaba
        </Text>
        <Text color="inkMuted" align="center">
          {q.from === 'here'
            ? `Your ${DEVICE} can’t place you exactly enough to give a direction this near. Follow the signs and the people around you.`
            : `This near, a saved city isn’t exact enough to give a direction. Your ${DEVICE}’s own place is.`}
        </Text>
      </>
    );
  } else {
    // PROPOSED (not drawn): no saved city, and the phone's place not given yet
    words = (
      <>
        <Arch />
        <Text variant="title2" align="center">
          Which way depends on where you are
        </Text>
        <Text color="inkMuted" align="center">
          {signedIn ? `Use your ${DEVICE}’s location, or add your city in your profile.` : `Your ${DEVICE}’s location is all it needs.`}
        </Text>
      </>
    );
  }
  return (
    <>
      <View style={styles.big}>{words}</View>
      {ask || q.from === null ? (
        <Card tone="raised" style={styles.card}>
          {ask ? ask.phoneOnly ? <PhoneOnly>{ask.words}</PhoneOnly> : <Text>{ask.words}</Text> : null}
          {ask?.action ? (
            <Button variant="primary" block onPress={q.useMyLocation}>
              {ask.action}
            </Button>
          ) : null}
          {q.from === null && signedIn ? (
            <Button block onPress={() => router.push(EDIT_PROFILE_HREF)}>
              Add your city
            </Button>
          ) : null}
        </Card>
      ) : null}
    </>
  );
}

/** What the phone would need, and the one press that gives it. Null when there is nothing to do. */
function askFor(q: QiblaNow): { words: string; action?: string; phoneOnly?: boolean } | null {
  const web = Platform.OS === 'web';
  if (q.access === 'settings') {
    return web
      ? { words: 'This browser keeps your location from the site. You can change that beside the address.' }
      : { words: 'The compass needs your location, and Muhasabah isn’t allowed to use it. You can allow it in your phone’s settings. It stays on this phone.', action: 'Open settings' };
  }
  if (q.access === 'off') return { words: 'Location is off for this whole phone. Turn it on in the phone’s settings, then try again.', action: 'Try again' };
  if (q.access === 'ask') {
    if (web) return { phoneOnly: true, words: 'The phone app turns with you. Here, your location gives the direction from exactly where you are. It isn’t sent to us or kept.', action: 'Use my location' };
    return { words: q.bearing === null ? 'It stays on this phone.' : 'To turn with your phone, the compass needs your location. It stays on this phone.', action: 'Use my location' };
  }
  if (q.missed || (q.near && q.from === 'here')) return { words: `Your ${DEVICE} couldn’t tell exactly where ${web ? 'you are' : 'it is. Near a window or outside it finds out sooner'}.`, action: 'Try again' };
  if (q.compass === 'quiet') return { words: 'The compass isn’t answering. Turn your phone a little, or use this direction with a map.' };
  return web ? { phoneOnly: true, words: 'The phone app turns with you. Here, use this direction with a map or a compass.' } : { words: 'This phone has no compass the app can use. You can use this direction with a map or another compass.' };
}

const useStyles = makeStyles((t) => ({
  scroll: { flex: 1, backgroundColor: t.colors.canvas },
  content: { flexGrow: 1, paddingHorizontal: t.space[5], gap: t.space[6], alignItems: 'center' },
  bar: { flexDirection: 'row', alignSelf: 'stretch', alignItems: 'center', marginHorizontal: -t.space[3] },
  barWords: { flex: 1, gap: t.space[1] / 2 },
  barEnd: { width: t.size.targetMin },
  waiting: { flexGrow: 1, justifyContent: 'center' },
  // Two lines of the longest words fit, so the dial doesn't move when they change
  words: { gap: t.space[1], minHeight: 92, justifyContent: 'center' },
  left: { fontSize: 26, lineHeight: 32, letterSpacing: 0 },
  check: { width: CHECK, height: CHECK, borderRadius: CHECK / 2, backgroundColor: t.colors.accent, alignItems: 'center', justifyContent: 'center' },
  foot: { gap: t.space[1], alignItems: 'center' },
  middle: { alignSelf: 'center' },
  big: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: t.space[3] },
  // The degrees are the answer here, so they're larger than any title
  degrees: { fontSize: 64, lineHeight: 76 },
  card: { alignSelf: 'stretch', gap: t.space[3] },
}));
