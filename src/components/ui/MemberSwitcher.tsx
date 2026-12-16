import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { makeStyles, useTheme } from '@/theme';
import { RIPPLE_ON_SURFACE, withAlpha } from '@/utils/color';
import { haptics } from '@/utils/haptics';
import { Avatar, type AvatarTone } from './Avatar';
import { Text } from './Text';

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
  /** The open space (controlled). */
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
export function MemberSwitcher({ members, value, defaultValue, onChange, label }: MemberSwitcherProps) {
  const theme = useTheme();
  const styles = useStyles();
  const [inner, setInner] = useState(defaultValue ?? members[0]?.id);
  const controlled = value !== undefined;
  const current = controlled ? value : inner;

  const choose = (id: string) => {
    if (id === current) return;
    if (!controlled) setInner(id);
    if (Platform.OS === 'ios') haptics.selection();
    onChange?.(id);
  };

  return (
    <View style={styles.members} accessibilityRole="radiogroup" accessibilityLabel={label ?? 'Whose space'}>
      {members.map((m) => {
        const on = m.id === current;
        return (
          <Pressable
            key={m.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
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
