import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { prayerTimesApi } from '@/api/users';
import type { AsrMethod, CalculationMethod, ManualTimes } from '@/api/types';
import { AuthScreen } from '@/components/layout/AuthScreen';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Text } from '@/components/ui/Text';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import {
  asrOptions,
  calculateTimes,
  formatPreviewTime,
  manualFromCalculated,
  methodOptions,
  PRAYERS,
  suggestedAsr,
  suggestedMethod,
  toHHMM,
} from '@/features/onboarding/prayer-methods';
import { TimeField } from '@/features/onboarding/TimeField';
import { COLUMN_MAX_SCALE, timeParts } from '@/features/prayer-times/time';
import { useOnboardingStore } from '@/store/onboarding';
import { makeStyles } from '@/theme';

type Mode = 'auto' | 'manual';

// Used only when there is no calculated time to start from.
const MANUAL_START: ManualTimes = { fajr: '05:30', zuhr: '12:45', asr: '16:15', maghrib: '18:05', isha: '19:45' };

/** Screens 24–25: Profile 3 · Prayer times (PUT /prayer-times/config). */
export default function Prayer() {
  const styles = useStyles();
  const { city, countryCode, located } = useOnboardingStore.getState();
  const suggested = suggestedMethod(countryCode);
  const options = useMemo(() => methodOptions(suggested), [suggested]);
  // Calculation needs coordinates; without them, entering times is the only way
  const [mode, setMode] = useState<Mode>(located ? 'auto' : 'manual');
  const [method, setMethod] = useState<CalculationMethod>(suggested);
  const [asr, setAsr] = useState<AsrMethod>(() => suggestedAsr(countryCode));
  const both = useMemo(() => {
    const on = (asrMethod: AsrMethod) => calculateTimes(located!.latitude, located!.longitude, { apiMethod: method, asrMethod });
    return located ? { STANDARD: on('STANDARD'), HANAFI: on('HANAFI') } : null;
  }, [located, method]);
  const preview = both && both[asr];
  const asrs = useMemo(
    () => asrOptions(suggestedAsr(countryCode), both && { STANDARD: formatPreviewTime(both.STANDARD.asr), HANAFI: formatPreviewTime(both.HANAFI.asr) }),
    [countryCode, both]
  );
  const [manual, setManual] = useState<ManualTimes>(() => (preview ? manualFromCalculated(preview) : MANUAL_START));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const finish = async () => {
    setSaving(true);
    setError(null);
    try {
      await prayerTimesApi.saveConfig(
        mode === 'auto' ? { calculationMode: 'AUTOMATIC', apiMethod: method, asrMethod: asr } : { calculationMode: 'MANUAL', manualTimes: manual }
      );
      useOnboardingStore.getState().reset();
      // Part of this step, on the phone; the web goes straight on to the time ahead
      router.replace('/onboarding/reminders');
    } catch (e) {
      setError(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AuthScreen
      navLabel="Your profile"
      onBack={() => router.back()}
      steps={{ count: 7, filled: 5, label: 'Step 5 of 7' }}
      overline="Step 5 of 7 · Prayer times"
      title="How should we set your prayer times?"
      body="Most people let us calculate them. If your masjid publishes its own timetable, you can enter it instead."
      footer={
        <>
          <Button variant="primary" size="lg" block loading={saving} onPress={finish}>
            Continue
          </Button>
          <Text variant="caption" color="inkMuted" align="center">
            {mode === 'auto'
              ? 'You can change this, or nudge any time by up to 15 minutes, in Settings.'
              : 'You can change these times any time in Settings.'}
          </Text>
        </>
      }
    >
      <SegmentedControl
        block
        label="How to set prayer times"
        value={mode}
        onChange={setMode}
        options={[
          { value: 'auto', label: 'Calculate for me' },
          { value: 'manual', label: 'I’ll enter them' },
        ]}
      />

      {mode === 'auto' ? (
        preview ? (
          <>
            <Card tone="raised" overline={city ? `Today in ${city}` : 'Today'}>
              <View style={styles.preview}>
                {PRAYERS.map((p) => (
                  <View key={p.key} style={styles.time} accessible accessibilityLabel={`${p.label} ${formatPreviewTime(preview[p.key])}`}>
                    <Text variant="caption" color="inkMuted" maxFontSizeMultiplier={COLUMN_MAX_SCALE}>
                      {p.label}
                    </Text>
                    <Text variant="label" tabular maxFontSizeMultiplier={COLUMN_MAX_SCALE}>
                      {timeParts(toHHMM(preview[p.key]))?.time}
                    </Text>
                    <Text variant="caption" color="inkMuted" maxFontSizeMultiplier={COLUMN_MAX_SCALE}>
                      {timeParts(toHHMM(preview[p.key]))?.half}
                    </Text>
                  </View>
                ))}
              </View>
            </Card>
            <View style={styles.methods}>
              <SectionTitle>Asr</SectionTitle>
              <RadioGroup label="Asr" value={asr} onChange={setAsr} options={asrs} />
            </View>
            <View style={styles.methods}>
              <SectionTitle>Calculation method</SectionTitle>
              <RadioGroup label="Calculation method" value={method} onChange={setMethod} options={options} />
            </View>
          </>
        ) : (
          // PROPOSED copy: no coordinates (location refused and the city couldn't be found)
          <Notice icon="location" title="We need your location to calculate times">
            Go back and use your current location, or enter the times from your masjid instead.
          </Notice>
        )
      ) : (
        <>
          <Text color="inkMuted">Enter the times from your masjid. They stay the same each day until you change them.</Text>
          <View style={styles.grid}>
            {[PRAYERS.slice(0, 2), PRAYERS.slice(2, 4), PRAYERS.slice(4)].map((row) => (
              <View key={row[0]!.key} style={styles.row}>
                {row.map((p) => (
                  <View key={p.key} style={styles.cell}>
                    <TimeField label={p.label} value={manual[p.key]} onChange={(v) => setManual((m) => ({ ...m, [p.key]: v }))} />
                  </View>
                ))}
                {row.length === 1 ? <View style={styles.cell} /> : null}
              </View>
            ))}
          </View>
        </>
      )}

      {error ? <Notice {...fallbackNotice(error)} /> : null}
    </AuthScreen>
  );
}

const useStyles = makeStyles((t) => ({
  preview: { flexDirection: 'row' },
  time: { flex: 1, alignItems: 'center', gap: 2 },
  methods: { gap: t.space[2] },
  // Screen 25: two columns, gap space-4 between rows and space-3 between columns
  grid: { gap: t.space[4] },
  row: { flexDirection: 'row', gap: t.space[3] },
  cell: { flex: 1 },
}));
