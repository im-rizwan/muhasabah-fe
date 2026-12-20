import { router } from 'expo-router';
import { DoneScreen } from '@/components/layout/DoneScreen';
import { Button } from '@/components/ui/Button';

/**
 * A link to a page the app doesn't have (an old or mistyped muhasabah:// link).
 * Replaces expo-router's developer "Unmatched Route" screen, which shows the
 * raw URL and a sitemap. The start (Opening) sends the person on to Today or
 * Sign in, whichever fits.
 */
export default function NotFound() {
  return (
    <DoneScreen
      icon="alert"
      title="This page isn’t here"
      body="The link may be old, or the page may have moved."
      footer={
        <Button variant="primary" size="lg" block onPress={() => router.replace('/')}>
          Go to the start
        </Button>
      }
    />
  );
}
