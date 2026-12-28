import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Enter } from '@/components/motion/Enter';
import { Loader } from '@/components/ui/Loader';
import { Motif } from '@/components/ui/Motif';
import { Text } from '@/components/ui/Text';
import { homeHref } from '@/features/key/home';
import { resumeBegun } from '@/features/auth/begun';
import { OpenNow } from '@/features/quick/OpenNow';
import { takeReturnTo } from '@/features/web/return-to';
import { welcomeFlag } from '@/services/flags';
import { useAuthStore } from '@/store/auth';
import { makeStyles } from '@/theme';

// flows.md, Step 0: after ~5 s the server is probably waking; say so.
const SLOW_AFTER_MS = 5000;
// While the server can't be reached, try again quietly.
const RETRY_AFTER_MS = 4000;
// Screens 02/06: the motif is 240 tall; the slow-load block sits 56 above the bottom.
const MOTIF_HEIGHT = 240;
const SLOW_BLOCK_BOTTOM = 56;
const LOADER_SIZE = 28;

/** Screens 02 and 06: Opening, while the session is checked. */
export default function Opening() {
  const styles = useStyles();
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const bootError = useAuthStore((s) => s.bootError);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    useAuthStore.getState().boot();
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  // Offline or still waking with no copy of the account on this device (a signed-in device opens
  // on its copy instead, store/auth boot): keep trying while the slow message shows
  useEffect(() => {
    if (!bootError) return undefined;
    setSlow(true);
    const timer = setTimeout(() => useAuthStore.getState().boot(), RETRY_AFTER_MS);
    return () => clearTimeout(timer);
  }, [bootError]);

  // A focus effect, not a plain effect: it runs once the navigator is mounted, so opening with the
  // session already known (the app relaunched with its state kept) can't navigate too early
  useFocusEffect(
    useCallback(() => {
      if (status === 'signedIn' && user) {
        router.replace(homeHref(takeReturnTo()));
      } else if (status === 'signedOut') {
        let live = true;
        // Closed while they looked for the code: back to the page that asks for it
        void Promise.all([resumeBegun(), welcomeFlag.seen().catch(() => false)]).then(
          ([begun, seen]) => {
            if (!live) return;
            if (begun) router.replace('/verify');
            else router.replace(seen ? '/sign-in' : '/welcome');
          }
        );
        return () => {
          live = false;
        };
      }
      return undefined;
    }, [status, user])
  );

  return (
    <View style={styles.screen}>
      <View style={styles.center}>
        <Enter index={0} style={styles.motif}>
          <Motif variant="dawn" align="center" height={MOTIF_HEIGHT} />
        </Enter>
        <Enter index={2} style={styles.words}>
          <Text variant="display" align="center" accessibilityRole="header">
            Muhasabah
          </Text>
          <Text color="inkMuted" align="center">
            A merciful place for honest reflection.
          </Text>
        </Enter>
      </View>
      {slow ? (
        <Enter index={0} style={[styles.bottom, styles.slow]}>
          <Loader size={LOADER_SIZE} />
          <Text align="center" accessibilityLiveRegion="polite">
            Waking things up
          </Text>
          <Text variant="caption" color="inkMuted" align="center">
            The first open after a while can take up to a minute. Thank you for your patience.
          </Text>
          <View style={styles.meanwhile}>
            <OpenNow words="These open right away" />
          </View>
        </Enter>
      ) : (
        <Enter index={4} style={styles.bottom}>
          <Text variant="arabicInline" color="inkMuted" align="center" accessibilityLabel="Muhasabah, in Arabic">
            مُحَاسَبَة
          </Text>
        </Enter>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.colors.canvas },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: t.space[6], gap: t.space[8] },
  motif: { alignSelf: 'stretch' },
  words: { alignItems: 'center', gap: t.space[2] },
  // 56 from the bottom edge in the 844pt pictures, home indicator included
  bottom: { position: 'absolute', left: t.space[6], right: t.space[6], bottom: SLOW_BLOCK_BOTTOM, alignItems: 'center' },
  slow: { gap: t.space[2] },
  meanwhile: { alignSelf: 'stretch', marginTop: t.space[4] },
}));
