import { View } from 'react-native';
import { Logo } from '@/components/ui/Logo';
import { Text } from '@/components/ui/Text';
import { makeStyles } from '@/theme';
import { APP_NAME, askPrayer, BUTTON, DISCREET, listed } from '../words';

/** A reminder as it looks on the phone, drawn with its real words. A picture: nothing in it can be pressed. */
export function ReminderPreview({ discreet = false }: { discreet?: boolean }) {
  const styles = useStyles();
  const { title, body } = discreet ? DISCREET : askPrayer('Asr');
  const buttons = discreet ? [BUTTON.done, BUTTON.notYet] : [BUTTON.onTime, BUTTON.later, BUTTON.notYet];
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`A reminder on your phone: ${title}. ${body} Its buttons are ${listed(buttons)}.`}
      style={styles.card}
    >
      <View style={styles.row}>
        <Logo wordmark={false} size={MARK} />
        <View style={styles.words}>
          <Text variant="caption" color="inkMuted">
            {APP_NAME}
          </Text>
          {title === APP_NAME ? null : <Text variant="label">{title}</Text>}
          <Text>{body}</Text>
        </View>
      </View>
      <View style={styles.buttons}>
        {buttons.map((label) => (
          <Text key={label} variant="label" color="accent">
            {label}
          </Text>
        ))}
      </View>
    </View>
  );
}

const MARK = 28;

const useStyles = makeStyles((t) => ({
  card: { alignSelf: 'stretch', padding: t.space[4], gap: t.space[3], borderRadius: t.radius.lg, backgroundColor: t.colors.surfaceRaised, borderWidth: 1, borderColor: t.colors.line },
  row: { flexDirection: 'row', gap: t.space[3] },
  words: { flex: 1, minWidth: 0, gap: 2 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', columnGap: t.space[6], rowGap: t.space[2], paddingStart: MARK + t.space[3] },
}));
