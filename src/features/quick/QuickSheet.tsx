import { useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { create } from 'zustand';
import { isHovered, usePressFade } from '@/components/web/hover';
import { Icon } from '@/components/ui/Icon';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { QuickLog, type QuickLogItem } from '@/components/ui/QuickLog';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { PAUSE_HREF } from '@/features/navigation';
import { canPause } from '@/features/pause/phone';
import { FEATURE, FEATURE_LINE, FEATURE_LINE_IPHONE } from '@/features/pause/words';
import { makeStyles } from '@/theme';
import { native } from '../../../modules/pause';
import { FIND_HREF } from './go';
import { LOG_FIRST, type Place } from './places';
import { usePlaces } from './useWho';

/** Whether Quick lies open. The button is in the tab bar, the sheet beside the tabs. */
export const useQuick = create<{ open: boolean }>(() => ({ open: false }));
export const openQuick = () => useQuick.setState({ open: true });
const closeQuick = () => useQuick.setState({ open: false });

const MORE = 'more';
const tile = ({ id, icon, title }: Place): QuickLogItem => ({ id, icon, label: title });

/**
 * Quick: what someone may need this moment, two presses from any tab. The
 * tools first, then a log of each kind, then Growth and screen time, which have no
 * tab, and the way into Find for everything else. Always the same things in the same
 * places, so it can be learned.
 */
export function QuickSheet() {
  const styles = useStyles();
  const router = useRouter();
  const open = useQuick((s) => s.open);
  const groups = usePlaces();
  const [more, setMore] = useState(false);
  // Gone to once the sheet has closed, as every sheet here does it
  const next = useRef<Href | null>(null);
  // The tabs went away with it open (signed out): it isn't there again when they come back
  useEffect(() => closeQuick, []);
  const [now, log, growth] = ['now', 'log', 'growth'].map((id) => groups.find((g) => g.id === id)!);
  const go = (href: Href) => {
    next.current = href;
    closeQuick();
  };
  const press = (places: Place[]) => (id: string) => (id === MORE ? setMore(true) : go(places.find((p) => p.id === id)!.href));
  const logs = more ? log!.places.map(tile) : [...log!.places.slice(0, LOG_FIRST).map(tile), { id: MORE, icon: 'more' as const, label: 'More' }];
  return (
    <Sheet
      visible={open}
      title="Quick"
      onClose={closeQuick}
      onClosed={() => {
        const href = next.current;
        next.current = null;
        setMore(false);
        if (href) router.push(href);
      }}
    >
      <View style={styles.section}>
        <SectionTitle>{now!.title}</SectionTitle>
        <QuickLog label={now!.title} items={now!.places.map(tile)} onSelect={press(now!.places)} />
      </View>
      <View style={styles.section}>
        <SectionTitle>{log!.title}</SectionTitle>
        <QuickLog label={log!.title} items={logs} onSelect={press(log!.places)} />
      </View>
      <ListGroup>
        <ListRow icon="intention" title={growth!.title} subtitle={growth!.places.map((p) => p.title).join(', ')} chevron onPress={() => go('/growth')} />
        {canPause ? <ListRow icon="phone" title={FEATURE} subtitle={native ? FEATURE_LINE : FEATURE_LINE_IPHONE} chevron onPress={() => go(PAUSE_HREF)} /> : null}
      </ListGroup>
      <FindButton onPress={() => go(FIND_HREF)} />
    </Sheet>
  );
}

/** Looks like the field it leads to: the keyboard comes up on Find itself, with room for what is found. */
function FindButton({ onPress }: { onPress: () => void }) {
  const styles = useStyles();
  const fade = usePressFade();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Find anything" onPress={onPress} style={(state) => [styles.find, fade, (state.pressed || isHovered(state)) && styles.pressed]}>
      <Icon name="search" color="inkMuted" />
      <Text color="inkMuted" style={styles.words}>
        Find anything
      </Text>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[2] },
  find: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2],
    minHeight: 50,
    paddingHorizontal: t.space[4],
    borderWidth: 1,
    borderColor: t.colors.lineStrong,
    borderRadius: t.radius.sm,
    backgroundColor: t.colors.surfaceRaised,
  },
  pressed: { backgroundColor: t.colors.surfaceSunken },
  words: { flex: 1 },
}));
