import { router } from 'expo-router';
import { DoneScreen } from '@/components/layout/DoneScreen';
import { Button } from '@/components/ui/Button';
import { Dots } from '@/components/ui/Dots';
import { View } from 'react-native';
import { makeStyles } from '@/theme';

/** Screen 18: Email confirmed. */
export default function Verified() {
  const styles = useStyles();
  return (
    <DoneScreen
      icon="check"
      title="Email confirmed"
      body="Welcome to Muhasabah. One last step: a few details so your prayer times are right for where you are."
      footer={
        <>
          <View style={styles.dots}>
            <Dots count={3} filled={2} label="Step 3 of 3 next" />
          </View>
          <Button variant="primary" size="lg" block onPress={() => router.replace('/onboarding/about')}>
            Continue
          </Button>
        </>
      }
    />
  );
}

const useStyles = makeStyles((t) => ({
  dots: { paddingBottom: t.space[2] },
}));
