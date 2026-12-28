import * as Linking from 'expo-linking';
import { Pressable, View } from 'react-native';
import { ariaChecked, spacePresses } from '@/components/web/aria';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { InlineLink } from '@/components/ui/TextLink';
import { makeStyles, size as sizes } from '@/theme';
import type { Agreement } from './agreement';

const BOX = 24;
const BOX_RING = 1.5;
const CHECK = 16;

export const AGREE_WORDS = 'I’m 18 or over. I agree to the Terms, and to Muhasabah keeping my entries as the Privacy Policy says.';
export const AGREE_MISSED = 'Please tick the box to make your account.';

export interface AgreeBoxProps {
  agreement: Agreement;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** They pressed on without it. */
  missed: boolean;
  disabled?: boolean;
}

/** Never ticked beforehand. The links are beside the box, not in it, so a screen reader reaches each of them. */
export function AgreeBox({ agreement, checked, onChange, missed, disabled = false }: AgreeBoxProps) {
  const styles = useStyles();
  const toggle = () => onChange(!checked);
  const link = (label: string, url: string) => <InlineLink onPress={() => Linking.openURL(url).catch(() => undefined)}>{label}</InlineLink>;
  return (
    <View>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked, disabled }}
          {...ariaChecked(checked)}
          {...spacePresses(disabled)}
          accessibilityLabel={AGREE_WORDS}
          disabled={disabled}
          onPress={toggle}
          style={styles.target}
        >
          <View style={[styles.box, missed && styles.boxMissed, checked && styles.boxOn]}>{checked ? <Icon name="check" size={CHECK} color="onAccent" /> : null}</View>
        </Pressable>
        <Text style={styles.words} onPress={disabled ? undefined : toggle}>
          I’m 18 or over. I agree to the {link('Terms', agreement.termsUrl)}, and to Muhasabah keeping my entries as the {link('Privacy Policy', agreement.privacyUrl)} says.
        </Text>
      </View>
      {missed ? (
        <Text variant="caption" color="danger" accessibilityLiveRegion="polite">
          {AGREE_MISSED}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  // The whole target is there to press; the box is drawn at its start, level with the first line. The words lie over its end
  target: { width: sizes.targetMin, height: sizes.targetMin, marginRight: -t.space[2], alignItems: 'flex-start' },
  box: {
    width: BOX,
    height: BOX,
    borderRadius: t.radius.xs,
    borderWidth: BOX_RING,
    borderColor: t.colors.lineStrong,
    backgroundColor: t.colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxMissed: { borderColor: t.colors.danger },
  boxOn: { borderColor: t.colors.accent, backgroundColor: t.colors.accent },
  words: { flex: 1 },
}));
