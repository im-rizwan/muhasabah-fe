import { router } from 'expo-router';
import { View } from 'react-native';
import { AuthScreen } from '@/components/layout/AuthScreen';
import { Button } from '@/components/ui/Button';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Notice } from '@/components/ui/Notice';
import { Text } from '@/components/ui/Text';
import { goBackOr, keepAccount } from '@/features/navigation';
import { useAuthStore } from '@/store/auth';
import { makeStyles, size as sizes } from '@/theme';

const DELETED: { icon: IconName; label: string }[] = [
  { icon: 'salah', label: 'Every prayer, Quran and dhikr log' },
  { icon: 'journal', label: 'All your reflections and notes' },
  { icon: 'intention', label: 'Your intentions, tasks and skills' },
  { icon: 'rhythm', label: 'Your rhythm, health and sleep history' },
];

/** Screen 56: Delete account · Before you go. */
export default function DeleteIntro() {
  const styles = useStyles();
  return (
    <AuthScreen
      navLabel="Delete account"
      onBack={() => goBackOr('/account')}
      backLabel="Account"
      flow
      sections
      overline="Delete account · 1 of 3"
      title="Before you go"
      body="Deleting your account is immediate and permanent. Everything you’ve recorded is removed straight away and can’t be recovered."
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
        <Text variant="overline" color="inkMuted" accessibilityRole="header">
          What will be deleted
        </Text>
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
        onAction={() => useAuthStore.getState().signOut()}
      >
        You can sign out and come back whenever you’re ready. Nothing is lost.
      </Notice>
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
