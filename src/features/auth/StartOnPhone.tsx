import { router } from 'expo-router';
import { View } from 'react-native';
import { AuthScreen } from '@/components/layout/AuthScreen';
import { Button } from '@/components/ui/Button';
import { PhoneOnly } from '@/components/ui/PhoneOnly';
import { Strong, Text } from '@/components/ui/Text';
import { WITH_PHONE_HREF } from '@/features/key/home';
import { goBackOr } from '@/features/navigation';
import { makeStyles } from '@/theme';
import { NOT_OFFERED } from './agreement';

/**
 * The website makes no accounts (Rizwan, 28 December 2026): people sign up in
 * the phone app, which holds their key, and then bring a browser in with a
 * scan. Every way to sign-up on the website ends here, /register and /verify
 * by address too. Accounts that were made on the website before go on as they
 * are, and sign in as ever.
 */
export function StartOnPhone() {
  const styles = useStyles();
  return (
    <AuthScreen
      navLabel="Start on your phone"
      onBack={() => goBackOr('/welcome')}
      title="Start on your phone"
      body="You make your account in the Muhasabah phone app. After that you can use it here too."
      footer={
        <>
          <Button variant="primary" size="lg" block icon="phone" onPress={() => router.replace(WITH_PHONE_HREF)}>
            Sign in with your phone
          </Button>
          <Button variant="quiet" size="lg" block onPress={() => router.replace('/sign-in')}>
            Use email and password
          </Button>
        </>
      }
    >
      <View style={styles.steps}>
        <Text>
          1. Open the phone app and press <Strong>Create account</Strong>.
        </Text>
        <Text>
          2. Come back here and press <Strong>Sign in with your phone</Strong>.
        </Text>
        <Text>3. Scan the code with your phone, and your entries are here.</Text>
      </View>
      <PhoneOnly>Your phone holds the key to what you log, so nobody else can read it. A browser can lose that key, so an account begins on the phone.</PhoneOnly>
      <Text variant="caption" color="inkMuted">
        {NOT_OFFERED}
      </Text>
    </AuthScreen>
  );
}

const useStyles = makeStyles((t) => ({ steps: { gap: t.space[2] } }));
