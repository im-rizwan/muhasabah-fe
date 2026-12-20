import { isApiError } from '@/api/errors';
import { Notice } from '@/components/ui/Notice';
import { Config } from '@/constants/config';
import * as Linking from 'expo-linking';
import { fallbackNotice } from './fallback-errors';

/** What a refused sign-in means for the screen (flows.md, Step 4). */
export type SignInOutcome =
  | { kind: 'wrong' } // 27: INVALID_CREDENTIALS
  | { kind: 'unverified' } // 29: EMAIL_NOT_VERIFIED (only after the right password)
  | { kind: 'limited' } // 31: PASSWORD_RESET_REQUIRED (5th wrong password; a code was emailed)
  | { kind: 'deactivated' } // 32: ACCOUNT_DEACTIVATED
  | { kind: 'other'; error: unknown };

export function signInOutcome(error: unknown): SignInOutcome {
  if (isApiError(error)) {
    switch (error.code) {
      case 'INVALID_CREDENTIALS':
        return { kind: 'wrong' };
      case 'EMAIL_NOT_VERIFIED':
        return { kind: 'unverified' };
      case 'PASSWORD_RESET_REQUIRED':
        return { kind: 'limited' };
      case 'ACCOUNT_DEACTIVATED':
        return { kind: 'deactivated' };
    }
  }
  return { kind: 'other', error };
}

interface SignInNoticeProps {
  outcome: SignInOutcome;
  email: string;
  onResetPassword: () => void;
}

/** The notice under the fields for each refused sign-in (27, 29, 31, 32). */
export function SignInNotice({ outcome, email, onResetPassword }: SignInNoticeProps) {
  switch (outcome.kind) {
    case 'wrong':
      return (
        <Notice tone="danger" title="That email and password don’t match." actionLabel="Reset password" onAction={onResetPassword}>
          Check for a typo, or reset your password if you can’t remember it.
        </Notice>
      );
    case 'unverified':
      return (
        <Notice icon="bell" title="Confirm your email to continue">
          Your account is waiting. We’ll send a 6‑digit code to {email}.
        </Notice>
      );
    case 'limited':
      return (
        <Notice icon="lock" title="Let’s make sure it’s you">
          After a few wrong passwords, we email a 6‑digit code to check it’s you. Enter it to choose a new password, and you’ll be signed straight in.
        </Notice>
      );
    case 'deactivated':
      // Product decision: no support email yet, so "Contact support" and its sentence stay hidden until one is set
      return Config.supportEmail ? (
        <Notice icon="lock" title="This account is unavailable" actionLabel="Contact support" onAction={() => Linking.openURL(`mailto:${Config.supportEmail}`).catch(() => undefined)}>
          If you think this is a mistake, write to us at {Config.supportEmail} and we’ll help.
        </Notice>
      ) : (
        <Notice icon="lock" title="This account is unavailable" />
      );
    case 'other':
      return <Notice {...fallbackNotice(outcome.error)} />;
  }
}
