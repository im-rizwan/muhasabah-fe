import { usePathname } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isApiError } from '@/api/errors';
import { useServerWake } from '@/api/wake';
import { Loader } from '@/components/ui/Loader';
import { Text } from '@/components/ui/Text';
import { useToastStore } from '@/components/ui/Toast';
import { makeStyles, useTheme } from '@/theme';

/**
 * The server sleeping and waking (api/wake.ts), as screens say it.
 *
 * The free Render plan puts the API to sleep after ~15 minutes idle and the
 * first request after that waits up to a minute. That is never an error: while
 * a request waits on it, ServerWakingHost shows a calm "Waking things up" over
 * whatever screen is open (sign in and codes included); a request that still
 * finds it starting after the wait shows `WAKING_NOTICE` words instead of
 * "Something went wrong" or "Couldn't reach Muhasabah".
 */
export const WAKING_COPY = {
  // The design's words (design-system/guide/2-patterns.md, "Slow first load"; flows/02-auth.md Step 0)
  title: 'Waking things up',
  // PROPOSED: the design's sentence is for the first open ("The first open can take up to a minute");
  // this one also fits waking mid-use.
  body: 'This can take up to a minute.',
} as const;

/**
 * PROPOSED copy (no design): a request that met the server still starting after
 * the wait. Same voice as fallback-errors.ts; `keeps` is the line the screen
 * already uses for what is safe.
 */
export const WAKING_NOTICE = {
  title: 'Still waking things up',
  body: 'Muhasabah is starting after a rest, which can take up to a minute. Please try again in a moment.',
} as const;

/** True for a request that met the server still starting and couldn't wait any longer. */
export function isWakingError(error: unknown): boolean {
  return isApiError(error) && error.isWaking;
}

/** True while a request is waiting on the server to start. */
export function useServerWaking(): boolean {
  return useServerWake((s) => s.waking);
}

const LOADER_SIZE = 20;

/**
 * A calm pill near the bottom, where toasts sit, while a request waits on the
 * server to start. It takes no touches, so nothing under it is blocked, and
 * steps aside for a toast. The Opening screen says it in its own words, so it
 * isn't shown there. Mounted once, in the root layout.
 */
export function ServerWakingHost() {
  const waking = useServerWaking();
  const pathname = usePathname();
  const toastShowing = useToastStore((s) => s.current !== null);
  const anchor = useToastStore((s) => s.anchors[s.anchors.length - 1]);
  const theme = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();

  if (!waking || toastShowing || pathname === '/') return null;

  return (
    <View pointerEvents="none" style={[styles.host, { bottom: anchor?.bottom ?? insets.bottom + theme.space[2] }]}>
      <View style={styles.pill} accessibilityRole="progressbar" accessibilityLiveRegion="polite" accessible accessibilityLabel={`${WAKING_COPY.title}. ${WAKING_COPY.body}`}>
        <Loader size={LOADER_SIZE} />
        <View style={styles.words}>
          <Text weight={600}>{WAKING_COPY.title}</Text>
          <Text variant="caption" color="inkMuted">
            {WAKING_COPY.body}
          </Text>
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  host: { position: 'absolute', left: t.space[4], right: t.space[4], alignItems: 'center' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    minHeight: t.size.targetMin,
    paddingVertical: t.space[2],
    paddingHorizontal: t.space[4],
    borderRadius: t.radius.sm,
    backgroundColor: t.colors.surfaceRaised,
    borderWidth: 1,
    borderColor: t.colors.line,
    boxShadow: t.shadows.overlay,
  },
  words: { flexShrink: 1 },
}));
