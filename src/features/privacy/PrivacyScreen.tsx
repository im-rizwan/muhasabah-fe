import { router } from 'expo-router';
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Config } from '@/constants/config';
import { RECOVERY_HREF } from '@/features/key/home';
import { goBackOr, REMINDERS_HREF, SETTINGS_HREF } from '@/features/navigation';
import { keep } from '@/ledger/here';
import { LOCKED, PRIVACY, SEEN, WEB_IS_WEAKER } from './words';

const open = (url: string) => void Linking.openURL(url).catch(() => undefined);

/**
 * Settings › Your privacy: what only they can read, what we can see all the
 * same, and what is in their own hands.
 */
export function PrivacyScreen() {
  const web = Platform.OS === 'web';
  const { standing, codeMark } = keep.state();
  return (
    <SettingsScreen backLabel="Settings" onBack={() => goBackOr(SETTINGS_HREF)} title="Your privacy" body={PRIVACY.page}>
      <ListGroup title="Only you can read" footer="We can’t open it, and neither can the companies that run our server for us.">
        {LOCKED.map((row) => (
          <ListRow key={row.title} {...row} />
        ))}
      </ListGroup>
      <ListGroup title="What we can see" footer={web ? WEB_IS_WEAKER : undefined}>
        {SEEN.map((row) => (
          <ListRow key={row.title} {...row} />
        ))}
      </ListGroup>
      <ListGroup title="In your hands" footer={web ? 'Anyone who uses this browser while you’re signed in can read what you’ve logged.' : 'Anyone who can unlock your phone can read what’s in the app.'}>
        {web ? null : <ListRow icon="bell" title="Reminders" subtitle="They can show on your lock screen. You choose what they say" chevron onPress={() => router.push(REMINDERS_HREF)} />}
        {standing === 'closed' ? null : (
          <ListRow icon="phone" title={web ? 'If you lose this browser' : 'If you lose this phone'} subtitle={codeMark === 'unseen' ? 'We can’t open your entries for you. Save a recovery code that can' : 'We can’t open your entries for you. Your recovery code can'} chevron onPress={() => router.push(RECOVERY_HREF)} />
        )}
      </ListGroup>
      {/* Only once they are public */}
      {Config.privacyUrl || Config.termsUrl ? (
        <ListGroup title="In full" footer="They open in your browser.">
          {Config.privacyUrl ? <ListRow icon="eye-off" title="Privacy Policy" chevron onPress={() => open(Config.privacyUrl)} /> : null}
          {Config.termsUrl ? <ListRow icon="journal" title="Terms" chevron onPress={() => open(Config.termsUrl)} /> : null}
        </ListGroup>
      ) : null}
    </SettingsScreen>
  );
}
