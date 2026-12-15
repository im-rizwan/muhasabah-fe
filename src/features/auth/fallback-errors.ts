import { isApiError } from '@/api/errors';
import { minutesPhrase } from '@/hooks/useCodeTimer';
import type { NoticeProps } from '@/components/ui/Notice';

/**
 * Notices for failures the auth designs don't draw: no connection, a server
 * error, or a limit on a screen without its own limit state. Screens map
 * every designed case themselves and fall back to this.
 *
 * PROPOSED copy (no design yet), written in the same voice; listed for review.
 */
export function fallbackNotice(error: unknown): Pick<NoticeProps, 'tone' | 'icon' | 'title' | 'children'> {
  if (isApiError(error) && error.isRateLimited) {
    const wait = error.retryAfterMinutes;
    return {
      tone: 'neutral',
      icon: 'clock',
      title: 'That’s a few tries in a row',
      children: wait ? `To keep your account safe, you can try again in ${minutesPhrase(wait)}.` : 'To keep your account safe, please wait a little and try again.',
    };
  }
  if (isApiError(error) && error.isNetwork) {
    return {
      tone: 'neutral',
      icon: 'globe',
      title: 'Couldn’t reach Muhasabah',
      children: 'Check your connection and try again. Nothing you entered has been lost.',
    };
  }
  return {
    tone: 'danger',
    title: 'Something went wrong on our side',
    children: 'Nothing you entered has been lost. Please try again in a moment.',
  };
}
