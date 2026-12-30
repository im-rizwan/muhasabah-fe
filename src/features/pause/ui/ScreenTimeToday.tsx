import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { PhoneOnly } from '@/components/ui/PhoneOnly';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { isHovered, usePressFade } from '@/components/web/hover';
import { PAUSE_HREF } from '@/features/navigation';
import { closeNote, openNote, useClosedNotes } from '@/features/shared/closed-notes';
import { fontFace, makeStyles } from '@/theme';
import { native, type UseDay } from '../../../../modules/pause';
import { canPause } from '../phone';
import { usePauseSettings } from '../settings';
import { notWords, rulesToday, usePhoneToday, type PhoneToday } from '../today';
import { minutesWords, totalOf } from '../usage';
import { FEATURE, TODAY } from '../words';

/** On the website, by which it is remembered once taken off. On a phone that is a setting (`line`). */
const NOTE_ID = 'screen-time-today';

/**
 * Screen time's place on Today, so that people know it is there: how long the
 * phone was used where the phone tells, what the app could do before it is set
 * up, and on the website that it is in the phone app. No figure is weighed or
 * judged. It can be taken off, and an iPhone that can't have it says nothing.
 */
export function ScreenTimeToday() {
  const styles = useStyles();
  const router = useRouter();
  const phone = usePhoneToday();
  const shown = usePauseSettings((s) => s.settings.line);
  const change = usePauseSettings((s) => s.change);
  const closed = useClosedNotes();
  const [open, setOpen] = useState(false);
  const web = Platform.OS === 'web';
  if (web ? NOTE_ID in closed : !canPause || !shown || !phone) return null;

  const see = () => router.push(PAUSE_HREF);
  const takeOff = () => {
    setOpen(false);
    if (web) closeNote(NOTE_ID, null);
    else change({ line: false });
    toast.show({ message: web ? 'Taken off this page' : `Taken off Today. ${FEATURE} can bring it back`, action: 'Undo', onAction: () => (web ? openNote(NOTE_ID) : change({ line: true })) });
  };
  return (
    <View style={styles.section} testID="screen-time-today">
      <SectionTitle action={<IconButton icon="more" label={`${FEATURE} on Today`} onPress={() => setOpen(true)} />}>{FEATURE}</SectionTitle>
      {web ? (
        <PhoneOnly icon="phone" title={TODAY.web.title}>
          {TODAY.web.words}
        </PhoneOnly>
      ) : (
        <Phone phone={phone!} onSee={see} />
      )}
      <Sheet visible={open} title={`${FEATURE} on Today`} onClose={() => setOpen(false)}>
        <ListGroup>
          <ListRow
            icon="phone"
            title={`Open ${FEATURE}`}
            chevron
            onPress={() => {
              setOpen(false);
              see();
            }}
          />
          <ListRow icon="eye-off" title="Take it off Today" chevron={false} onPress={takeOff} />
        </ListGroup>
      </Sheet>
    </View>
  );
}

function Phone({ phone, onSee }: { phone: PhoneToday; onSee: () => void }) {
  const styles = useStyles();
  const fade = usePressFade();
  const settings = usePauseSettings((s) => s.settings);
  if (phone.kind === 'invite') {
    const { title, words, action } = TODAY[native ? 'android' : 'iphone'];
    return (
      <View style={[styles.card, styles.invite]}>
        <View>
          <Text style={styles.title}>{title}</Text>
          <Text variant="caption" color="inkMuted">
            {words}
          </Text>
        </View>
        <Button variant="secondary" size="md" style={styles.start} onPress={onSee}>
          {action}
        </Button>
      </View>
    );
  }
  if (phone.kind === 'asks') {
    return (
      <View style={styles.section}>
        <View style={styles.card}>
          <ListRow icon="check" title="Your apps ask you first" subtitle={notWords(phone.not) ?? 'Before one of them opens, you choose.'} chevron onPress={onSee} />
        </View>
        <Text variant="caption" color="inkMuted" style={styles.foot}>
          {TODAY.iphone.none}
        </Text>
      </View>
    );
  }
  const minutes = totalOf(phone.days[phone.days.length - 1]);
  const time = minutes ? minutesWords(minutes) : 'Less than a minute';
  const rules = rulesToday(phone.status, settings, phone.not, Date.now());
  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${time} so far today, on this phone`}
        accessibilityHint={`Opens ${FEATURE}`}
        onPress={onSee}
        style={(s) => [styles.used, fade, (s.pressed || isHovered(s)) && styles.pressed]}
      >
        <View style={styles.words}>
          <Text tabular style={styles.figure}>
            {time}
          </Text>
          <Text variant="caption" color="inkMuted">
            so far today, on this phone
          </Text>
        </View>
        <Week days={phone.days} />
      </Pressable>
      <ListRow icon={rules.wrong ? 'alert' : 'phone'} title={rules.title} subtitle={rules.words} chevron onPress={onSee} divider />
    </View>
  );
}

const TALLEST = 44;
/** The days side by side, today last. The figures are on the page it opens. */
function Week({ days }: { days: readonly UseDay[] }) {
  const styles = useStyles();
  const totals = days.map(totalOf);
  const most = Math.max(...totals, 1);
  if (totals.filter(Boolean).length < 2) return null;
  return (
    <View style={styles.week} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {totals.map((n, i) => (
        <View key={days[i]!.day} style={[styles.bar, { height: Math.max(3, (n / most) * TALLEST) }, i === totals.length - 1 && styles.now]} />
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[2] },
  card: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md, overflow: 'hidden' },
  invite: { gap: t.space[4], padding: t.space[4] },
  start: { alignSelf: 'flex-start' },
  title: { fontFamily: fontFace('serif', 500), fontSize: 20, lineHeight: 28 },
  foot: { paddingHorizontal: t.space[1] },
  used: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], padding: t.space[4] },
  pressed: { backgroundColor: t.colors.surfaceSunken },
  words: { flex: 1, minWidth: 0 },
  figure: { fontFamily: fontFace('sans', 500), fontSize: 26, lineHeight: 32 },
  week: { flexDirection: 'row', alignItems: 'flex-end', gap: 5, height: TALLEST },
  bar: { width: 8, borderRadius: 4, backgroundColor: t.colors.presence2 },
  now: { backgroundColor: t.colors.accent },
}));
