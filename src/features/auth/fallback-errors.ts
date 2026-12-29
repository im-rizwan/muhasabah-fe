import { isApiError } from '@/api/errors';
import { minutesPhrase } from '@/hooks/useCodeTimer';
import type { NoticeProps } from '@/components/ui/Notice';
import { isWakingError, WAKING_NOTICE } from '@/features/shared/server-waking';

/** Another key took the place of the one on this device. */
export const keyReplaced = (error: unknown): boolean => isApiError(error) && ['KEY_REPLACED', 'WRITE_TOKEN_WRONG'].includes(error.code);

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
  if (isApiError(error) && error.code === 'EMAIL_LIMIT') {
    return {
      tone: 'neutral',
      icon: 'clock',
      title: 'We can’t send any more emails today',
      children: 'Please try again tomorrow. Nothing you entered has been lost.',
    };
  }
  if (isApiError(error) && error.code === 'EMAIL_SERVICE_ERROR') {
    return {
      tone: 'neutral',
      icon: 'clock',
      title: 'The email didn’t go out',
      children: 'That’s on our side. Please try again in a few minutes. Nothing you entered has been lost.',
    };
  }
  if (isApiError(error) && error.code === 'TERMS_NOT_AGREED') {
    return {
      tone: 'neutral',
      icon: 'phone',
      title: 'Please update Muhasabah',
      children: 'Our Terms have changed since this version. Get the newest one, and then make your account there.',
    };
  }
  if (isApiError(error) && error.code === 'REMOVAL_HELD') {
    return {
      tone: 'neutral',
      icon: 'lock',
      title: 'Another device of yours stopped this',
      children: 'That was a short while ago. Do it on that device, or write to us if it wasn’t you.',
    };
  }
  if (keyReplaced(error)) {
    return {
      tone: 'neutral',
      icon: 'lock',
      title: 'Your recovery code was changed on another device',
      children: 'Open your entries here with the newest one first, then try again. Nothing has changed.',
    };
  }
  if (isApiError(error) && error.code === 'SERVER_FULL') {
    return {
      tone: 'neutral',
      icon: 'clock',
      title: 'We have no room for new people right now',
      children: 'Your account is ready. We’re making room, so please open Muhasabah again tomorrow.',
    };
  }
  if (isWakingError(error)) {
    // The server was asleep and is still starting (features/shared/server-waking.tsx): calm, never "went wrong"
    return {
      tone: 'neutral',
      icon: 'clock',
      title: WAKING_NOTICE.title,
      children: `${WAKING_NOTICE.body} Nothing you entered has been lost.`,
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
