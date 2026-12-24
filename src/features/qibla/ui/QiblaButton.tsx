import { useRouter } from 'expo-router';
import { Button } from '@/components/ui/Button';
import { makeStyles } from '@/theme';
import { QIBLA_HREF } from '../routes';

/** At the end of the "Salah" heading, on Today and on the Salah page: one press from the prayer to its direction. */
export function QiblaButton() {
  const router = useRouter();
  const styles = useStyles();
  return (
    <Button variant="quiet" size="sm" icon="salah" style={styles.pill} accessibilityHint="Shows which way to face" onPress={() => router.push(QIBLA_HREF)}>
      Qibla
    </Button>
  );
}

const HEIGHT = 44;

const useStyles = makeStyles((t) => ({
  pill: { minHeight: HEIGHT, paddingLeft: t.space[3], paddingRight: t.space[4], borderRadius: t.radius.full, borderColor: t.colors.lineStrong },
}));
