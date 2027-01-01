import { router } from 'expo-router';
import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { makeStyles } from '@/theme';
import { START_HREF } from '../routes';

/** Today's place for the routine before there is one, under its tab. */
export function StartSmallCard() {
  const styles = useStyles();
  return (
    <View style={styles.card}>
      <Text>Choose one to three small things to do most days. They’ll wait for you here, each one tap to log.</Text>
      <Button variant="secondary" size="md" block onPress={() => router.push(START_HREF)}>
        Choose a routine
      </Button>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space[4], padding: t.space[4], backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md },
}));
