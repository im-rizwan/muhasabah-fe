import { router } from 'expo-router';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { PhoneOnly } from '@/components/ui/PhoneOnly';
import { RECOVERY_HREF } from '@/features/key/home';
import { goBackOr } from '@/features/navigation';

/** A browser has no key that it could give away, so it can't let another device in. The phone does. */
export function AddDeviceScreen() {
  return (
    <SettingsScreen backLabel="Signed-in devices" onBack={() => goBackOr('/account/devices')} title="Add a device" body="Your phone does this: open Muhasabah there, then Settings, Add a device.">
      <PhoneOnly icon="phone" title="Only the phone app can do this">
        A browser doesn’t hold your key, so it can’t give it to another device. Without a phone that’s signed in, your recovery code opens your entries.
      </PhoneOnly>
      <ListGroup>
        <ListRow icon="lock" title="Recovery code" chevron onPress={() => router.push(RECOVERY_HREF)} />
      </ListGroup>
    </SettingsScreen>
  );
}
