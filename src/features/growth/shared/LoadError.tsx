// Copied from feat/worship (src/features/worship) so Growth doesn't depend on an unmerged branch; fold the two together once both are in main.
import { Notice } from '@/components/ui/Notice';
import { isApiError } from '@/api/errors';

/**
 * A section that couldn't load and has nothing cached to show. The words are
 * the app's own for a lost connection or a server fault (fallback-errors.ts).
 */
export function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const network = isApiError(error) && error.isNetwork;
  return network ? (
    <Notice tone="neutral" icon="globe" title="Couldn’t reach Muhasabah" actionLabel="Try again" onAction={onRetry}>
      Check your connection and try again. Anything you log still saves on this device.
    </Notice>
  ) : (
    <Notice tone="danger" title="Something went wrong on our side" actionLabel="Try again" onAction={onRetry}>
      Please try again in a moment.
    </Notice>
  );
}
