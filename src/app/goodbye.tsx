import { router } from 'expo-router';
import { useEffect } from 'react';
import { DoneScreen } from '@/components/layout/DoneScreen';
import { Button } from '@/components/ui/Button';
import { Motif } from '@/components/ui/Motif';
import { useAuthStore } from '@/store/auth';

// Screen 64: the returning motif is 180 tall
const MOTIF_HEIGHT = 180;

/** Screen 64: Your account has been deleted. Forgets everything kept on this device. */
export default function Goodbye() {
  useEffect(() => {
    // The account is already gone on the server: a keychain write failing here changes nothing to show
    useAuthStore.getState().forgetAccount().catch(() => undefined);
  }, []);

  return (
    <DoneScreen
      art={<Motif variant="return" align="center" height={MOTIF_HEIGHT} />}
      title="Your account has been deleted"
      body="Your entries are gone from our server and from this device. The locked backups go within 8 days, and another phone or browser you used may still hold its own copy. Thank you for the time you spent here. May your path be blessed, and the door is always open if you return."
      footer={
        <Button size="lg" block onPress={() => router.replace('/welcome')}>
          Close
        </Button>
      }
    />
  );
}
