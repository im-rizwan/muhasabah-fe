import type { ErrorBoundaryProps } from 'expo-router';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DoneScreen } from '@/components/layout/DoneScreen';
import { Button } from '@/components/ui/Button';
import { ThemeProvider } from '@/theme';

/**
 * What a screen shows when its code throws while drawing: a calm, recoverable
 * screen instead of a red box (development) or a closed app (release).
 * Exported as expo-router `ErrorBoundary`s:
 *
 * - `RootErrorBoundary` (src/app/_layout.tsx) catches anything left, the root
 *   layout included, so it brings its own providers and offers Try again
 *   only: with the root navigator gone there is nowhere to go.
 * - `SignedInErrorBoundary` (src/app/(app)/_layout.tsx) catches the tabs and
 *   every signed-in screen; the root navigator still runs, so it can also
 *   take the person back to Today.
 */
function ScreenError({ retry, leave }: { retry: () => Promise<void>; leave?: { label: string; onPress: () => void } }) {
  return (
    <DoneScreen
      icon="alert"
      title="Something went wrong on this screen"
      body="Your entries are saved. Try again, and if it keeps happening, close and reopen the app."
      footer={
        <>
          <Button variant="primary" size="lg" block onPress={() => void retry()}>
            Try again
          </Button>
          {leave ? (
            <Button variant="quiet" size="lg" block onPress={leave.onPress}>
              {leave.label}
            </Button>
          ) : null}
        </>
      }
    />
  );
}

export function RootErrorBoundary({ retry }: ErrorBoundaryProps) {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <ScreenError retry={retry} />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

export function SignedInErrorBoundary({ retry }: ErrorBoundaryProps) {
  const toToday = () => {
    // Point the signed-in stack at Today first, then draw it again
    router.replace('/today');
    void retry();
  };
  return <ScreenError retry={retry} leave={{ label: 'Go to Today', onPress: toToday }} />;
}
