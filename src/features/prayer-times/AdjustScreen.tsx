import { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { PrayerName } from '@/api/types';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Button } from '@/components/ui/Button';
import { Loader } from '@/components/ui/Loader';
import { Notice } from '@/components/ui/Notice';
import { Stepper } from '@/components/ui/Stepper';
import { Text } from '@/components/ui/Text';
import { goBackOr } from '@/features/navigation';
import { PRAYER_TIMES_HREF } from '@/features/today/routes';
import { useOfflineMutation } from '@/sync';
import { makeStyles } from '@/theme';
import { adjustmentsOf, calculatedTimes, savePrayerAdjustments } from './mutations';
import { usePrayerTimesConfig, useTodayTimes } from './queries';
import { displayTime, FIVE, shiftTime } from './time';

export const ADJUST_MIN = -15;
export const ADJUST_MAX = 15;

/** "Calculated 5:36 AM · now 5:38 AM", or just "12:33 PM" when it isn't moved. */
export function adjustDetail(calculated: string | undefined, minutes: number): string {
  if (!calculated) return '';
  if (!minutes) return displayTime(calculated);
  return `Calculated ${displayTime(calculated)} · now ${displayTime(shiftTime(calculated, minutes))}`;
}

/**
 * PT-Adjust: −/+ in 1-minute steps from −15 to +15 for each prayer, showing
 * the calculated time and the new one. Save = PATCH /prayer-times/adjustments,
 * back to Prayer times with the PT-Adjust-saved toast. Reset sets all five to
 * zero here; Save applies it.
 */
export function AdjustScreen() {
  const styles = useStyles();
  const config = usePrayerTimesConfig();
  const times = useTodayTimes();
  const save = useOfflineMutation(savePrayerAdjustments);
  const [draft, setDraft] = useState<Record<PrayerName, number> | null>(null);

  useEffect(() => {
    if (config.data && !draft) setDraft(adjustmentsOf(config.data));
  }, [config.data, draft]);

  const calculated = calculatedTimes(times.data, config.data);
  const manual = config.data?.calculationMode === 'MANUAL';

  const onSave = () => {
    if (!draft) return;
    save.mutate(
      {
        adjustments: {
          fajrAdjustment: draft.fajr,
          zuhrAdjustment: draft.zuhr,
          asrAdjustment: draft.asr,
          maghribAdjustment: draft.maghrib,
          ishaAdjustment: draft.isha,
        },
        calculated,
      },
      { toast: { message: 'Adjustments saved. Today’s times are updated.' } }
    );
    goBackOr(PRAYER_TIMES_HREF);
  };

  const ready = !!draft && !manual;

  return (
    <SettingsScreen
      backLabel="Prayer times"
      onBack={() => goBackOr(PRAYER_TIMES_HREF)}
      title="Adjust each prayer"
      body="Move a time earlier or later by up to 15 minutes. It applies every day until you change it."
      footer={
        ready ? (
          <>
            <Button variant="primary" size="lg" block onPress={onSave}>
              Save adjustments
            </Button>
            <Button
              variant="quiet"
              size="lg"
              block
              onPress={() => setDraft({ fajr: 0, zuhr: 0, asr: 0, maghrib: 0, isha: 0 })}
            >
              Reset all to calculated times
            </Button>
          </>
        ) : undefined
      }
    >
      {manual ? (
        // Reached by hand-entered times only through a stale link; PROPOSED body for this page
        <Notice icon="clock" title="Adjusting isn’t needed here">
          Adjustments are for calculated times. To move a time, edit it on Prayer times.
        </Notice>
      ) : !draft ? (
        <View style={styles.loading}>
          <Loader label="Loading" />
        </View>
      ) : (
        <View style={styles.section} accessibilityLabel="Adjustments">
          {FIVE.map(({ key, label }, i) => (
            <View key={key} style={[styles.row, i > 0 && styles.divider]}>
              <View style={styles.rowText}>
                <Text variant="label">{label}</Text>
                <Text variant="caption" color="inkMuted" tabular>
                  {adjustDetail(calculated?.[key], draft[key])}
                </Text>
              </View>
              <Stepper
                label={label}
                value={draft[key]}
                onChange={(n) => setDraft({ ...draft, [key]: n })}
                min={ADJUST_MIN}
                max={ADJUST_MAX}
                unit="minute"
                suffix="min"
                lessWord="earlier"
                moreWord="later"
                signed
              />
            </View>
          ))}
        </View>
      )}
    </SettingsScreen>
  );
}

const ROW_MIN_HEIGHT = 72;

const useStyles = makeStyles((t) => ({
  loading: { alignItems: 'center', paddingVertical: t.space[8] },
  section: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md, paddingHorizontal: t.space[4] },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: ROW_MIN_HEIGHT, paddingVertical: t.space[2] },
  divider: { borderTopWidth: 1, borderTopColor: t.colors.line },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
}));
