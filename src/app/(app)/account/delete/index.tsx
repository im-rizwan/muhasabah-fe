import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { AuthScreen } from '@/components/layout/AuthScreen';
import { Button } from '@/components/ui/Button';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Notice } from '@/components/ui/Notice';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Text } from '@/components/ui/Text';
import { goBackOr, keepAccount } from '@/features/navigation';
import { useNoCode } from '@/features/key/KeyNeed';
import { SignOutSheet } from '@/features/key/SignOutSheet';
import { keep } from '@/ledger/here';
import { makeStyles, size as sizes } from '@/theme';

const DELETED: { icon: IconName; label: string }[] = [
  { icon: 'salah', label: 'Every prayer, Quran and dhikr log' },
  { icon: 'journal', label: 'All your reflections and notes' },
  { icon: 'intention', label: 'Your lists, intentions, tasks and skills' },
  { icon: 'rhythm', label: 'Your rhythm, health and sleep history' },
];

/** Screen 56: Delete account · Before you go. */
export default function DeleteIntro() {
  const styles = useStyles();
  // They started again without their code, and the server still has what was there before
  const waits = keep.state((k) => !!k.apart);
  const [signingOut, setSigningOut] = useState(false);
  const noCode = useNoCode();
  return (
    <AuthScreen
      navLabel="Delete account"
      onBack={() => goBackOr('/account')}
      backLabel="Account"
      flow
      sections
      overline="Delete account · 1 of 3"
      title="Before you go"
      body={
        waits
          ? 'This device can’t open your earlier entries. So we email you first, and delete your account 14 days later. After that, nothing can be recovered.'
          : 'Deleting your account is immediate and permanent. Everything you’ve recorded is removed from our server straight away and can’t be recovered. The locked backups go within 8 days.'
      }
      footer={
        <>
          <Button variant="secondary" size="lg" block onPress={() => router.push('/account/delete/confirm')}>
            Continue
          </Button>
          <Button variant="quiet" size="lg" block onPress={keepAccount}>
            Keep my account
          </Button>
        </>
      }
    >
      <View style={styles.section}>
        <SectionTitle>What will be deleted</SectionTitle>
        <View style={styles.list}>
          {DELETED.map((item, i) => (
            <View key={item.icon} style={[styles.row, i > 0 && styles.divider]}>
              <Icon name={item.icon} size={sizes.iconSm} color="inkMuted" />
              <Text style={styles.label}>{item.label}</Text>
            </View>
          ))}
        </View>
        <Text variant="caption" color="inkMuted" style={styles.note}>
          There’s no way to download a copy yet.
        </Text>
      </View>
      <Notice
        icon="moon"
        title="Just need a break?"
        actionLabel="Sign out instead"
        onAction={() => setSigningOut(true)}
      >
        You can sign out and come back whenever you’re ready. {noCode ? 'You don’t have a recovery code yet, so save one first: you’ll need it to open your entries again.' : 'You’ll need your recovery code to open your entries again.'}
      </Notice>
      <SignOutSheet visible={signingOut} onClose={() => setSigningOut(false)} />
    </AuthScreen>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[2] },
  list: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], paddingVertical: t.space[3], paddingHorizontal: t.space[4] },
  divider: { borderTopWidth: 1, borderTopColor: t.colors.line },
  label: { flex: 1 },
  // Screen 56: the note is inset space-1 from the list's edge
  note: { marginHorizontal: t.space[1] },
}));
