import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { DoneScreen } from '@/components/layout/DoneScreen';
import { Button } from '@/components/ui/Button';
import { Motif } from '@/components/ui/Motif';
import { useAuthStore } from '@/store/auth';

// Screen 64: the returning motif is 180 tall
const MOTIF_HEIGHT = 180;
const ELSEWHERE = 'The locked backups go within 8 days, and another phone or browser you used may still hold its own copy.';

/** Screen 64: Your account has been deleted. Forgets everything kept on this device, and says so when the phone didn't let it. */
export default function Goodbye() {
  const [refused, setRefused] = useState(false);
  const [busy, setBusy] = useState(true);
  const forget = useCallback(async () => {
    setBusy(true);
    setRefused(await useAuthStore.getState().forgetAccount().then(() => false, () => true));
    setBusy(false);
  }, []);
  useEffect(() => void forget(), [forget]);

  return (
    <DoneScreen
      art={<Motif variant="return" align="center" height={MOTIF_HEIGHT} />}
      title="Your account has been deleted"
      body={
        refused
          ? `Your entries are gone from our server. This device couldn’t remove everything it kept of you, which can happen when it has no space left. Free up some space, then try again. ${ELSEWHERE}`
          : `${busy ? 'Your entries are gone from our server, and they’re being removed from this device now.' : 'Your entries are gone from our server and from this device.'} ${ELSEWHERE} Thank you for the time you spent here. May your path be blessed, and the door is always open if you return.`
      }
      footer={
        <>
          {refused ? (
            <Button variant="primary" size="lg" block loading={busy} onPress={() => void forget()}>
              Try again
            </Button>
          ) : null}
          <Button size="lg" block onPress={() => router.replace('/welcome')}>
            Close
          </Button>
        </>
      }
    />
  );
}
