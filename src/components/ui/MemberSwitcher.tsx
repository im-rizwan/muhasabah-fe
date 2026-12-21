import { Platform, Pressable, View } from 'react-native';
import { makeStyles, useTheme } from '@/theme';
import { RIPPLE_ON_SURFACE, withAlpha } from '@/utils/color';
import { haptics } from '@/utils/haptics';
import { Avatar, type AvatarTone } from './Avatar';
import { Text } from './Text';
import { useControllable } from './useControllable';
import { ariaChecked, arrowKeys } from '@/components/web/aria';

export interface Member {
  id: string;
  name: string;
  /** e.g. "You", "Age 9". */
  role?: string;
  /** A steady tone per person so people learn them. Default teal. */
  tone?: AvatarTone;
}

export interface MemberSwitcherProps {
  members: Member[];
  /** The open space (controlled); `undefined` means no one chosen. Leave the prop out to let the switcher keep its own. */
  value?: string;
  /** The first open space when uncontrolled. Defaults to the first member. */
  defaultValue?: string;
  onChange?: (id: string) => void;
  /** Accessible name of the group. Default "Whose space". */
  label?: string;
}

// .mh-member: at least 84px wide. The active avatar gets a 2px canvas gap and a 2px accent ring.
const MEMBER_MIN_WIDTH = 84;
const RING = 2;
const RING_GAP = 2;

/**
 * Switches between the spaces a parent or guardian looks after. Each person's
 * space is separate: no combined scores, no comparisons. The active person
 * has a ring and a raised surface; repeat their name in the screen title.
 */
export function MemberSwitcher(props: MemberSwitcherProps) {
  const { members, value, defaultValue, onChange, label } = props;
  const theme = useTheme();
  const styles = useStyles();
  // Passing `value` at all makes it controlled, so `value={undefined}` shows no one chosen.
  const controlled = 'value' in props;
  const has = (id: string | undefined) => id !== undefined && members.some((m) => m.id === id);
  const [chosen, setChosen] = useControllable<string | undefined>(
    value,
    defaultValue ?? members[0]?.id,
    (id) => {
      if (id !== undefined) onChange?.(id);
    },
    controlled
  );
  // Uncontrolled, the members may arrive after the first render (still loading), or the
  // kept person may leave the list: fall back to the default, then the first member.
  const current = controlled || has(chosen) ? chosen : has(defaultValue) ? defaultValue : members[0]?.id;

  const choose = (id: string) => {
    if (id === current) return;
    if (Platform.OS === 'ios') haptics.selection();
    setChosen(id);
  };

  return (
    <View style={styles.members} accessibilityRole="radiogroup" accessibilityLabel={label ?? 'Whose space'} {...arrowKeys('radio')}>
      {members.map((m) => {
        const on = m.id === current;
        return (
          <Pressable
            key={m.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            {...ariaChecked(on)}
            accessibilityLabel={m.role ? `${m.name}, ${m.role}` : m.name}
            onPress={() => choose(m.id)}
            android_ripple={{ color: withAlpha(theme.colors.accent, RIPPLE_ON_SURFACE) }}
            style={[styles.member, on && styles.memberOn]}
          >
            <View style={[styles.ring, on && styles.ringOn]}>
              <Avatar name={m.name} tone={m.tone} />
            </View>
            <Text variant="label" align="center">
              {m.name}
            </Text>
            {m.role ? (
              <Text variant="caption" color="inkMuted" align="center">
                {m.role}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  members: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[3] },
  member: {
    alignItems: 'center',
    gap: t.space[1],
    paddingVertical: t.space[3],
    paddingHorizontal: t.space[2],
    minWidth: MEMBER_MIN_WIDTH,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: t.radius.md,
    overflow: 'hidden',
  },
  memberOn: { backgroundColor: t.colors.surface, borderColor: t.colors.line },
  // The ring is drawn outside the avatar (box-shadow on the web) without moving layout.
  ring: {
    margin: -(RING + RING_GAP),
    padding: RING_GAP,
    borderWidth: RING,
    borderColor: 'transparent',
    borderRadius: t.radius.full,
  },
  ringOn: { borderColor: t.colors.accent, backgroundColor: t.colors.canvas },
}));
