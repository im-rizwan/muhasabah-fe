import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { isHovered, usePressFade } from '@/components/web/hover';
import { fontFace, makeStyles, useTheme } from '@/theme';
import { Icon, type IconName } from './Icon';
import { bannerTones, type ReturnBannerTone } from './ReturnBanner';
import { Text } from './Text';

export interface StripNote {
  /** What it is about: another id is another note. */
  id: string;
  icon: IconName;
  title: string;
  /** One short sentence, two at most. With very large text it gives way to the action, and a screen reader still says it. */
  words: string;
  /** What a press on the note does. */
  action?: string;
  onAction?: () => void;
  /** A second way, under the first. */
  second?: string;
  onSecond?: () => void;
  tone?: ReturnBannerTone;
}

export interface NoteStripProps {
  /** Null: nothing to say. What stood there closes up. */
  note: StripNote | null;
  onClose: (id: string) => void;
  /** The gap that the column leaves under it: it closes with it. */
  gap?: number;
}

const CLOSE_ICON = 20;
/** From this text size on, title and action say it. */
const LARGE_TEXT = 1.5;

/**
 * One low line over a page, about something that isn't the page itself: a
 * greeting, or something of theirs that waits. The cross closes it at once,
 * and what is under it comes up to its place.
 */
export function NoteStrip({ note, onClose, gap = 0 }: NoteStripProps) {
  const last = useRef(note);
  if (note) last.current = note;
  const [{ stands, time }, setNow] = useState<{ stands: 'no' | 'yes' | 'going'; time: number }>({ stands: note ? 'yes' : 'no', time: 0 });
  // Each note that comes gets a room of its own: the one before left its room closed
  if (note && stands !== 'yes') setNow({ stands: 'yes', time: time + 1 });
  if (!note && stands === 'yes') setNow({ stands: 'going', time });
  const shown = note ?? last.current;
  if (stands === 'no' || !shown) return null;
  return (
    <Room key={time} going={!note} gap={gap} onGone={() => setNow((was) => (was.stands === 'going' && was.time === time ? { stands: 'no', time } : was))}>
      {(measured) => <Strip note={shown} onClose={() => onClose(shown.id)} onHeight={measured} />}
    </Room>
  );
}

/**
 * The room a note takes on the page: whole, or closing up. One that has begun to
 * close never opens again. Reanimated doesn't take back a height or a margin
 * that a style stops naming, so the next note would stand in a closed room, and
 * the page would lie over it.
 */
function Room({ going, gap, onGone, children }: { going: boolean; gap: number; onGone: () => void; children: (measured: (height: number) => void) => ReactNode }) {
  const theme = useTheme();
  const styles = useStyles();
  const height = useRef(0);
  const gone = useRef(onGone);
  useEffect(() => void (gone.current = onGone));
  const left = useSharedValue(1);
  const full = useSharedValue(0);
  useEffect(() => {
    if (!going) return undefined;
    if (theme.reduceMotion) {
      gone.current();
      return undefined;
    }
    full.value = height.current;
    left.value = withTiming(0, { duration: theme.duration.base, easing: theme.easing.standard });
    const after = setTimeout(() => gone.current(), theme.duration.base);
    return () => clearTimeout(after);
  }, [going, left, full, theme]);
  const closing = useAnimatedStyle(() => (left.value === 1 ? { opacity: 1 } : { opacity: Math.max(0, left.value * 2 - 1), height: full.value * left.value, marginBottom: -gap * (1 - left.value) }));
  return (
    <Animated.View
      style={[going && styles.going, closing]}
      pointerEvents={going ? 'none' : 'auto'}
      aria-hidden={going}
      importantForAccessibility={going ? 'no-hide-descendants' : 'auto'}
      accessibilityElementsHidden={going}
      testID={going ? undefined : 'note-strip'}
    >
      {children((h) => void (height.current = h))}
    </Animated.View>
  );
}

function Strip({ note, onClose, onHeight }: { note: StripNote; onClose: () => void; onHeight: (height: number) => void }) {
  const theme = useTheme();
  const styles = useStyles();
  const fade = usePressFade();
  const large = useWindowDimensions().fontScale >= LARGE_TEXT;
  const { icon, title, words, action, onAction, second, onSecond, tone = 'neutral' } = note;
  const p = bannerTones(theme, tone);
  const says = (
    <>
      <View style={styles.icon}>
        <Icon name={icon} size={theme.size.iconSm} rawColor={p.icon} />
      </View>
      <View style={styles.text}>
        <Text style={[tone === 'neutral' ? styles.title : styles.greeting, { color: p.fg }]}>{title}</Text>
        <Text variant="label" weight={400} style={{ color: tone === 'neutral' ? theme.colors.inkMuted : p.fg }}>
          {large && action ? null : words}
          {large || !action || !words ? '' : ' '}
          {action ? (
            <Text variant="label" weight={600} style={[styles.action, { color: tone === 'neutral' ? theme.colors.accent : p.fg }]}>
              {action}
            </Text>
          ) : null}
        </Text>
      </View>
    </>
  );
  return (
    <View style={[styles.strip, { backgroundColor: p.bg, borderColor: p.border }]} onLayout={(e) => onHeight(e.nativeEvent.layout.height)} accessibilityLiveRegion="polite">
      <View style={styles.main}>
        {onAction ? (
          <Pressable accessibilityRole="button" accessibilityLabel={[`${title}.`, words, action].filter(Boolean).join(' ')} onPress={onAction} style={(s) => [styles.says, fade, (s.pressed || isHovered(s)) && styles.pressed]}>
            {says}
          </Pressable>
        ) : (
          <View style={styles.says} accessible accessibilityLabel={`${title}. ${words}`}>
            {says}
          </View>
        )}
        {second ? (
          <Pressable accessibilityRole="button" onPress={onSecond} style={(s) => [styles.second, fade, (s.pressed || isHovered(s)) && styles.pressed]}>
            <Text variant="label" weight={600} style={[styles.action, { color: theme.colors.accent }]}>
              {second}
            </Text>
          </Pressable>
        ) : null}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Close “${title}”`} onPress={onClose} style={(s) => [styles.close, fade, (s.pressed || isHovered(s)) && { backgroundColor: p.pressed }]} testID="note-close">
        <Icon name="close" size={CLOSE_ICON} rawColor={tone === 'neutral' ? theme.colors.inkMuted : p.fg} />
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  going: { overflow: 'hidden' },
  strip: { flexDirection: 'row', alignItems: 'flex-start', borderRadius: t.radius.md, borderWidth: 1 },
  main: { flex: 1, minWidth: 0 },
  says: { flexDirection: 'row', gap: t.space[3], minHeight: t.size.targetMin, paddingVertical: t.space[3] - 2, paddingLeft: t.space[4], borderRadius: t.radius.md },
  pressed: { opacity: 0.6 },
  icon: { paddingTop: 1 },
  text: { flex: 1, minWidth: 0 },
  title: { fontFamily: fontFace('sans', 600), fontSize: 15, lineHeight: 20 },
  greeting: { fontFamily: fontFace('serif', 500), fontSize: 17, lineHeight: 22 },
  action: { textDecorationLine: 'underline' },
  second: { minHeight: t.size.targetMin, justifyContent: 'center', paddingLeft: t.space[4] + t.size.iconSm + t.space[3] },
  close: { width: t.size.targetMin, height: t.size.targetMin, borderRadius: t.radius.full, alignItems: 'center', justifyContent: 'center' },
}));
