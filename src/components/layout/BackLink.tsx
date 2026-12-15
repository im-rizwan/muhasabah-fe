import { Pressable } from 'react-native';
import { makeStyles, size as sizes } from '@/theme';
import { Icon } from '../ui/Icon';
import { Text } from '../ui/Text';

export interface BackLinkProps {
  /** "Back" in the auth flow; the parent's name ("Settings", "Account") elsewhere. */
  label?: string;
  onPress: () => void;
  /** Horizontal padding: space-2 in the auth nav, space-1 on settings screens. */
  inset?: 'auth' | 'settings';
}

// The chevron sits 2px from the label in every screen's nav.
const ICON_GAP = 2;

/** The back control at the top of a screen: accent chevron and label, 48 tall. */
export function BackLink({ label = 'Back', onPress, inset = 'auth' }: BackLinkProps) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label === 'Back' ? 'Back' : `Back to ${label}`}
      onPress={onPress}
      style={[styles.link, inset === 'settings' ? styles.settings : styles.auth]}
    >
      {({ pressed }) => (
        <>
          <Icon name="chevron-left" color={pressed ? 'accentPressed' : 'accent'} />
          <Text variant="label" color={pressed ? 'accentPressed' : 'accent'}>
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: ICON_GAP,
    minHeight: sizes.targetMin,
  },
  auth: { paddingHorizontal: t.space[2] },
  settings: { paddingHorizontal: t.space[1] },
}));
