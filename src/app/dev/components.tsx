import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dots } from '@/components/ui/Dots';
import { IconButton } from '@/components/ui/IconButton';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Loader } from '@/components/ui/Loader';
import { Logo } from '@/components/ui/Logo';
import { Motif, type MotifVariant } from '@/components/ui/Motif';
import { Notice } from '@/components/ui/Notice';
import { OTPInput } from '@/components/ui/OTPInput';
import { PasswordField } from '@/components/ui/PasswordField';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { RhythmCalendar, type PresenceLevel } from '@/components/ui/RhythmCalendar';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { SelectField } from '@/components/ui/SelectField';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { InlineLink, LinkButton } from '@/components/ui/TextLink';
import { TextField } from '@/components/ui/TextField';
import { toast } from '@/components/ui/Toast';
import { makeStyles, ThemeProvider, themeIds, typeStyles, type ThemeId, type TypeStyleName } from '@/theme';
import { passwordRequirements } from '@/utils/password-rules';

/**
 * Development gallery: every component in every state, in a chosen theme.
 * Used to compare against the design pictures. Not linked from the app.
 */
/** Developer gallery: never reachable in a release build (muhasabah://dev/components). */
export default function ComponentGalleryRoute() {
  if (!__DEV__) return <Redirect href="/" />;
  return <ComponentGallery />;
}

function ComponentGallery() {
  const params = useLocalSearchParams<{ theme?: string }>();
  const initial = themeIds.find((id) => id === params.theme) ?? 'light';
  const [themeId, setThemeId] = useState<ThemeId>(initial);
  return (
    <ThemeProvider override={themeId}>
      <Gallery themeId={themeId} onTheme={setThemeId} />
    </ThemeProvider>
  );
}

const LEVELS: (PresenceLevel | null)[] = [
  2, 3, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 2, 3, 4, 2, 2, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 2, 2, 3, 2, 1, 2, 2, 3, 4, 3, 2, 2, 1, 1,
  2, 3, 2, 2, 3, 2, 2, 3, 3, 4, 2, 1, 2, 3, 2, null, null, null, null, null,
];

function Gallery({ themeId, onTheme }: { themeId: ThemeId; onTheme: (id: ThemeId) => void }) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const [password, setPassword] = useState('Evening-light');
  const [code, setCode] = useState('482');
  const [seg, setSeg] = useState<'auto' | 'manual'>('auto');
  const [method, setMethod] = useState<'KARACHI' | 'MWL' | 'ISNA'>('KARACHI');
  const [sheet, setSheet] = useState(false);
  const [motif, setMotif] = useState<MotifVariant>('dawn');

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 40 }]}>
        <SegmentedControl
          label="Theme"
          block
          options={themeIds.map((id) => ({ value: id, label: id }))}
          value={themeId}
          onChange={onTheme}
        />

        <Section title="Type">
          {(Object.keys(typeStyles) as TypeStyleName[]).map((v) => (
            <Text key={v} variant={v}>
              {v.startsWith('arabic') ? 'مُحَاسَبَة' : `${v} · Muhasabah 0:42`}
            </Text>
          ))}
        </Section>

        <Section title="Buttons">
          <Button variant="primary" size="lg" block>Create account</Button>
          <Button size="lg" block icon="location">Use my current location</Button>
          <Button variant="quiet" size="lg" block>I already have an account</Button>
          <Button variant="danger-quiet" size="lg" block>Remove</Button>
          <Button variant="danger" size="lg" block>Delete my account permanently</Button>
          <Button variant="primary" size="lg" block loading>Creating your account</Button>
          <Button variant="primary" size="lg" block disabled>Try again in 12 minutes</Button>
          <View style={styles.row}>
            <Button size="sm">Sign out</Button>
            <Button>Medium</Button>
            <IconButton icon="close" label="Close" variant="soft" />
            <IconButton icon="more" label="More" />
          </View>
          <Text color="inkMuted">
            Already have an account? <InlineLink strong onPress={() => undefined}>Sign in</InlineLink>
          </Text>
          <LinkButton minHeight={32} onPress={() => undefined}>Forgot password?</LinkButton>
          <Dots count={3} filled={1} label="Step 1 of 3" />
        </Section>

        <Section title="Fields">
          <TextField label="Email" placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" />
          <TextField label="Email" defaultValue="amina@example" error="This email looks incomplete. Check the part after the @." />
          <TextField label="What should we call you?" placeholder="Your name" helper="Shown only to you. Any language or script is fine." showFocus />
          <PasswordField label="New password" autoComplete="new-password" value={password} onChangeText={setPassword} requirements={passwordRequirements(password)} />
          <SelectField label="Country" placeholder="Choose your country" onPress={() => setSheet(true)} />
          <SelectField label="Fajr" icon="clock" value="5:12 AM" />
        </Section>

        <Section title="Code">
          <OTPInput value={code} onChange={setCode} onComplete={(c) => toast.show({ message: `Code ${c}` })} showFocus />
          <OTPInput value="482913" onChange={() => undefined} error="That code isn’t valid or has expired." />
          <OTPInput value="" onChange={() => undefined} disabled />
        </Section>

        <Section title="Notices">
          <Notice tone="danger" title="There’s already an account with this email." actionLabel="Sign in instead" secondaryLabel="Reset password" />
          <Notice tone="success" title="New code sent">Use the newest code. Earlier ones won’t work.</Notice>
          <Notice icon="clock" title="This code has expired">Codes last 10 minutes. Send a new one and enter the newest code you receive.</Notice>
          <Notice tone="danger" icon="clock" title="Too many attempts">For your security, you can try again in 12 minutes.</Notice>
          <Button onPress={() => toast.show({ message: 'Password changed. You’ve been signed out on your other devices.' })}>Show toast</Button>
          <Button onPress={() => setSheet(true)}>Show sheet</Button>
        </Section>

        <Section title="Choices">
          <SegmentedControl
            label="How to set prayer times"
            block
            options={[{ value: 'auto', label: 'Calculate for me' }, { value: 'manual', label: 'I’ll enter them' }]}
            value={seg}
            onChange={setSeg}
          />
          <RadioGroup
            label="Calculation method"
            value={method}
            onChange={setMethod}
            options={[
              { value: 'KARACHI', label: 'University of Islamic Sciences, Karachi', description: 'Pakistan, India, Bangladesh, Afghanistan', meta: 'Suggested' },
              { value: 'MWL', label: 'Muslim World League', description: 'Europe, Far East, parts of the Americas' },
              { value: 'ISNA', label: 'Islamic Society of North America', description: 'United States and Canada' },
            ]}
          />
          <ListGroup title="Sign-in and security">
            <ListRow icon="mail" title="Change email" onPress={() => undefined} />
            <ListRow icon="lock" title="Change password" onPress={() => undefined} />
            <ListRow icon="phone" title="Signed-in devices" value="3" onPress={() => undefined} />
          </ListGroup>
          <ListGroup footer="Immediately and permanently removes your account and everything you’ve logged.">
            <ListRow tone="danger" title="Delete account" onPress={() => undefined} />
          </ListGroup>
        </Section>

        <Section title="Art">
          <Logo size={28} />
          <Logo size={16} />
          <SegmentedControl
            label="Motif"
            block
            options={(['dawn', 'day', 'dusk', 'night', 'return'] as const).map((v) => ({ value: v, label: v }))}
            value={motif}
            onChange={setMotif}
          />
          <Motif variant={motif} height={200} align="center" />
          <Loader size={28} label="Waking things up" />
          <RhythmCalendar overline="Your rhythm" title="This season" summary="You showed up 41 days." levels={LEVELS} />
          <Card tone="raised" overline="Today in Pune">
            <Text>Card body</Text>
          </Card>
        </Section>
      </ScrollView>

      <Sheet
        visible={sheet}
        title="Sign out of this iPhone?"
        onClose={() => setSheet(false)}
        actions={
          <>
            <Button variant="primary" size="lg" block onPress={() => setSheet(false)}>Sign out</Button>
            <Button size="lg" block onPress={() => setSheet(false)}>Cancel</Button>
          </>
        }
      >
        <Text color="inkMuted">
          Everything you’ve logged is saved to your account. You’ll need your email and password to sign back in here. Your other devices stay signed in.
        </Text>
      </Sheet>
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <Text variant="overline" color="inkMuted">{title}</Text>
      {children}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.colors.canvas },
  content: { paddingHorizontal: t.space[5], gap: t.space[8] },
  section: { gap: t.space[4] },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], flexWrap: 'wrap' },
}));
