import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { formatSeconds } from '@/hooks/useCodeTimer';
import { makeStyles } from '@/theme';

interface ResendRowProps {
  /** Seconds until a new code may be sent. */
  resendIn: number;
  sending: boolean;
  onResend: () => void;
  /** While a code is being checked: the row keeps its height but shows nothing (17, 37). */
  hidden?: boolean;
}

/**
 * Screens 11, 12 and 14: a centred row, at least 44 tall, holding either
 * "You can send a new code in 0:42" or a quiet "Send a new code".
 */
export function ResendRow({ resendIn, sending, onResend, hidden }: ResendRowProps) {
  const styles = useStyles();
  return (
    <View style={styles.row}>
      {hidden ? null : resendIn > 0 ? (
        <Text variant="caption" color="inkMuted" align="center" accessibilityLiveRegion="none">
          You can send a new code in <Text variant="caption" color="inkMuted" tabular>{formatSeconds(resendIn)}</Text>
        </Text>
      ) : (
        <Button variant="quiet" loading={sending} onPress={onResend}>
          {sending ? 'Sending code' : 'Send a new code'}
        </Button>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  // A row, because a button that isn't `block` stands at the start of a column
  row: { flexDirection: 'row', minHeight: t.size.controlMd, alignItems: 'center', justifyContent: 'center' },
}));
