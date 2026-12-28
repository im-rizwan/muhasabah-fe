import { router } from 'expo-router';
import { useState } from 'react';
import { authApi } from '@/api/auth';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { keep } from '@/ledger/here';
import { thisDeviceName } from '@/services/user-agent';
import { useAuthStore } from '@/store/auth';
import { RECOVERY_HREF } from './home';
import { useAskUnseen } from './KeyNeed';
import { changes } from './words';

/**
 * Asks before signing out, and says what would go with it: entries that only
 * this device has, or the last way to open them. Everything a person can press
 * to sign out of a device that has their key goes through here
 * (sign-out.static.test.ts). `everywhere`: every other device too.
 */
export function SignOutSheet({ visible, onClose, everywhere = false }: { visible: boolean; onClose: () => void; everywhere?: boolean }) {
  const { standing, waiting, codeKept, codeMark, hasKey, changingKey } = keep.state();
  useAskUnseen(visible && codeMark === 'unseen');
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<unknown>(null);
  const device = thisDeviceName();
  const unsent = waiting > 0;
  const signOut = async () => {
    setBusy(true);
    setTrouble(null);
    try {
      if (everywhere) {
        // While this session still counts. What can't be sent stays here, locked, until they sign in again
        await keep.send();
        await authApi.logoutAll();
        await useAuthStore.getState().signOut({ reason: 'everywhere', local: true });
      } else await useAuthStore.getState().signOut({ losing: unsent });
      router.replace('/sign-in');
    } catch (e) {
      setTrouble(e);
      setBusy(false);
    }
  };
  // Its key is here, also while the entries are still on their way
  const doubt = (standing === 'open' || standing === 'arriving') && !codeKept;
  // Nobody ever had a code: without another device, signing out would lose everything
  const none = doubt && codeMark === 'unseen';
  const losing = unsent && !everywhere;
  const careful = losing || none;
  return (
    <Sheet
      visible={visible}
      title={everywhere ? 'Sign out everywhere?' : `Sign out of this ${device}?`}
      onClose={busy ? undefined : onClose}
      actions={
        <>
          <Button variant={careful ? 'secondary' : 'primary'} size="lg" block loading={busy} onPress={() => void signOut()}>
            {busy ? 'Signing out' : losing ? 'Sign out and lose them' : everywhere ? 'Sign out everywhere' : 'Sign out'}
          </Button>
          {busy ? null : (
            <Button variant={careful ? 'primary' : 'secondary'} size="lg" block onPress={onClose}>
              {careful ? 'Stay signed in' : 'Cancel'}
            </Button>
          )}
        </>
      }
    >
      {everywhere ? (
        <Text color="inkMuted">This signs you out right away on every device, including this {device} and any you’ve lost or shared.</Text>
      ) : null}
      <Text color="inkMuted">
        {standing === 'closed'
          ? 'Everything you’ve logged is saved to your account. You’ll need your email and password to sign back in here. ' + (everywhere ? '' : ' Your other devices stay signed in.')
          : 'This device forgets your key and your entries. To open them here again you’ll need your email, your password, and your recovery code or a code from another device.'}
      </Text>
      {losing ? (
        <Notice icon="alert" title={waiting === 1 ? 'One change is only on this device' : `${waiting} changes are only on this device`}>
          They couldn’t be sent yet, and signing out would lose them. Try again once you’re connected.
        </Notice>
      ) : unsent ? (
        <Notice icon="clock" title={`${changes(waiting)} couldn’t be sent yet`}>
          {`On this ${device} they stay locked until you sign in here again.`}
        </Notice>
      ) : null}
      {changingKey ? (
        <Notice icon="alert" title="Your new code isn’t in use yet">
          If you sign out now, only your old code opens your entries. If you’ve lost it, stay signed in until the new one is ready.
        </Notice>
      ) : doubt ? (
        <Notice
          icon="alert"
          title={none ? 'You don’t have a recovery code yet' : 'Do you still have your recovery code?'}
          {...(standing === 'open'
            ? {
                actionLabel: none ? 'Save one first' : 'Check it first',
                onAction: () => {
                  onClose();
                  router.push(RECOVERY_HREF);
                },
              }
            : null)}
        >
          Without it, or another device {everywhere ? 'where you’ve opened them' : 'that’s signed in'}, nobody can open what you’ve logged{hasKey || none ? '' : ', and a browser can’t show a code for another device'}.
        </Notice>
      ) : null}
      {trouble ? <Notice {...fallbackNotice(trouble)} /> : null}
    </Sheet>
  );
}
