import { router } from 'expo-router';
import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Text } from '@/components/ui/Text';
import { makeStyles } from '@/theme';
import { START_HREF } from '../routes';

/** Today's place for the routine before there is one. */
export function StartSmallCard() {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <SectionTitle>Your routine</SectionTitle>
      <View style={styles.card}>
        <Text>Choose one to three small things to do most days. They’ll wait for you here, each one tap to log.</Text>
        <Button variant="secondary" size="md" block onPress={() => router.push(START_HREF)}>
          Choose a routine
        </Button>
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[2] },
  card: { gap: t.space[4], padding: t.space[4], backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md },
}));
