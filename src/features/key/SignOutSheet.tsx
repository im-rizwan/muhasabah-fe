import { router } from 'expo-router';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { keep } from '@/ledger/here';
import { thisDeviceName } from '@/services/user-agent';
import { useAuthStore } from '@/store/auth';
import { RECOVERY_HREF } from './home';

/** Asks before signing out, and says what would go with it: entries that only this device has, or the last way to open them. */
export function SignOutSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { standing, waiting, codeKept, hasKey, changingKey } = keep.state();
  const [busy, setBusy] = useState(false);
  const device = thisDeviceName();
  const unsent = waiting > 0;
  const signOut = async () => {
    setBusy(true);
    await useAuthStore.getState().signOut({ losing: unsent });
    router.replace('/sign-in');
  };
  const doubt = standing === 'open' && !codeKept;
  return (
    <Sheet
      visible={visible}
      title={`Sign out of this ${device}?`}
      onClose={busy ? undefined : onClose}
      actions={
        <>
          <Button variant={unsent ? 'secondary' : 'primary'} size="lg" block loading={busy} onPress={() => void signOut()}>
            {busy ? 'Signing out' : unsent ? 'Sign out and lose them' : 'Sign out'}
          </Button>
          {busy ? null : (
            <Button variant={unsent ? 'primary' : 'secondary'} size="lg" block onPress={onClose}>
              {unsent ? 'Stay signed in' : 'Cancel'}
            </Button>
          )}
        </>
      }
    >
      <Text color="inkMuted">
        {standing === 'closed'
          ? 'Everything you’ve logged is saved to your account. You’ll need your email and password to sign back in here. Your other devices stay signed in.'
          : 'This device forgets your key and your entries. To open them here again you’ll need your email, your password, and your recovery code or a code from another device.'}
      </Text>
      {unsent ? (
        <Notice icon="alert" title={waiting === 1 ? 'One change is only on this device' : `${waiting} changes are only on this device`}>
          They couldn’t be sent yet, and signing out would lose them. Try again once you’re connected.
        </Notice>
      ) : changingKey ? (
        <Notice icon="clock" title="Your new code isn’t in use yet">
          If you sign out now, your old code goes on counting.
        </Notice>
      ) : doubt ? (
        <Notice
          icon="alert"
          title="Do you still have your recovery code?"
          actionLabel="Check it first"
          onAction={() => {
            onClose();
            router.push(RECOVERY_HREF);
          }}
        >
          Without it, or another device that’s signed in, nobody can open what you’ve logged{hasKey ? '' : ', and a browser can’t show a code for another device'}.
        </Notice>
      ) : null}
    </Sheet>
  );
}
