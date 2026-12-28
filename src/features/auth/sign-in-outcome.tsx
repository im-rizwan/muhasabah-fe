import * as Linking from 'expo-linking';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import { isApiError } from '@/api/errors';
import { Notice } from '@/components/ui/Notice';
import { Text } from '@/components/ui/Text';
import { Config } from '@/constants/config';
import { makeStyles } from '@/theme';
import { fallbackNotice } from './fallback-errors';

/** What a refused sign-in means for the screen (flows.md, Step 4). */
export type SignInOutcome =
  | { kind: 'wrong' } // 27: INVALID_CREDENTIALS
  | { kind: 'unverified' } // 29: EMAIL_NOT_VERIFIED (only after the right password)
  | { kind: 'limited' } // 31: PASSWORD_RESET_REQUIRED (5th wrong password; the person asks for a code, or waits 15 minutes)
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
      // The website finishes no sign-ups (StartOnPhone.tsx)
      if (Platform.OS === 'web') {
        return (
          <Notice icon="phone" title="Finish signing up on your phone">
            Your email isn’t confirmed yet. Sign in in the Muhasabah phone app, and it sends you a code.
          </Notice>
        );
      }
      return (
        <Notice icon="bell" title="Confirm your email to continue">
          Your account is waiting. We’ll send a 6‑digit code to {email}.
        </Notice>
      );
    case 'limited':
      return (
        <Notice icon="lock" title="Let’s make sure it’s you">
          That was a few wrong passwords in a row. We can email you a 6‑digit code to choose a new one, or you can try your password again in 15 minutes.
        </Notice>
      );
    case 'deactivated':
      return <DeactivatedNotice />;
    case 'other':
      return <Notice {...fallbackNotice(outcome.error)} />;
  }
}

interface DeactivatedNoticeProps {
  /** EXPO_PUBLIC_SUPPORT_EMAIL (eas.json, .env.production); a prop so tests can set it. */
  supportEmail?: string;
}

/**
 * Screen 32: "This account is unavailable" with the support address and
 * "Contact support", which opens a new email. With no address configured
 * (e.g. a development build), only the title shows, as product decided before
 * one existed. If no email app opens, the address is shown on its own line so
 * it can be copied (PROPOSED: the design doesn't draw this).
 */
export function DeactivatedNotice({ supportEmail = Config.supportEmail }: DeactivatedNoticeProps) {
  const styles = useStyles();
  const [noMailApp, setNoMailApp] = useState(false);

  if (!supportEmail) return <Notice icon="lock" title="This account is unavailable" />;

  const contact = async () => {
    try {
      await Linking.openURL(`mailto:${supportEmail}`);
      setNoMailApp(false);
    } catch {
      setNoMailApp(true);
    }
  };

  return (
    <View style={styles.group}>
      <Notice icon="lock" title="This account is unavailable" actionLabel="Contact support" onAction={contact}>
        If you think this is a mistake, write to us at {supportEmail} and we’ll help.
      </Notice>
      {noMailApp ? (
        <View style={styles.copy} accessibilityLiveRegion="polite">
          <Text variant="caption" color="inkMuted">
            No email app opened on this device. Copy our address and write to us from any email:
          </Text>
          <Text selectable weight={600}>
            {supportEmail}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  group: { gap: t.space[3] },
  copy: { gap: t.space[1] },
}));
