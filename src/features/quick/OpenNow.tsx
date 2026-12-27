import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { OPEN_QIBLA_HREF } from '@/features/qibla/routes';
import { OPEN_QURAN_HREF } from '@/features/quran/ways';
import { makeStyles } from '@/theme';

/** The two things that can't wait for a password or a sleeping server, on Sign in and on Opening. */
export function OpenNow({ words }: { words: string }) {
  const styles = useStyles();
  const router = useRouter();
  return (
    <View role="group" accessibilityLabel={words} style={styles.box}>
      <Text variant="caption" color="inkMuted" align="center">
        {words}
      </Text>
      <View style={styles.row}>
        <Button variant="quiet" size="sm" icon="salah" style={styles.pill} accessibilityHint="Shows which way to face" onPress={() => router.push(OPEN_QIBLA_HREF)}>
          Qibla
        </Button>
        <Button variant="quiet" size="sm" icon="quran" style={styles.pill} onPress={() => router.push(OPEN_QURAN_HREF)}>
          Quran
        </Button>
      </View>
    </View>
  );
}

const HEIGHT = 48;

const useStyles = makeStyles((t) => ({
  box: { alignSelf: 'stretch', gap: t.space[2] },
  row: { flexDirection: 'row', gap: t.space[3] },
  pill: { flex: 1, minHeight: HEIGHT, borderRadius: t.radius.full, borderColor: t.colors.lineStrong },
}));
