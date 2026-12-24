import { useMemo } from 'react';
import type { AsrMethod } from '@/api/types';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { Text } from '@/components/ui/Text';
import { asrOptions } from '@/features/onboarding/prayer-methods';
import { goBackOr } from '@/features/navigation';
import { localDay } from '@/features/today/date';
import { PRAYER_TIMES_HREF } from '@/features/today/routes';
import { skyTimes } from '@/ledger/world';
import { useAuthStore } from '@/store/auth';
import { useOfflineMutation } from '@/sync';
import { savePrayerConfig } from './mutations';
import { usePrayerTimesConfig } from './queries';
import { displayTime } from './time';
import { useSuggestedAsr } from './useSuggestedMethod';

/** When Asr begins: the schools of law differ, and each choice shows today's time where the person lives. */
export function AsrScreen() {
  const config = usePrayerTimesConfig();
  const user = useAuthStore((s) => s.user);
  const suggested = useSuggestedAsr();
  const save = useOfflineMutation(savePrayerConfig);
  const { apiMethod = null, asrMethod = null, calculationMode } = config.data ?? {};
  const value = calculationMode === 'AUTOMATIC' ? (asrMethod ?? 'STANDARD') : null;

  const { latitude = null, longitude = null, timezone = null } = user ?? {};
  const options = useMemo(() => {
    const at = (asr: AsrMethod) => displayTime(skyTimes({ latitude: latitude!, longitude: longitude!, timezone }, { apiMethod: apiMethod!, asrMethod: asr }, localDay()).asr);
    return asrOptions(suggested, apiMethod && latitude !== null && longitude !== null ? { STANDARD: at('STANDARD'), HANAFI: at('HANAFI') } : null);
  }, [suggested, apiMethod, latitude, longitude, timezone]);

  const choose = (next: AsrMethod) => {
    if (next === value || !apiMethod) return;
    save.mutate({ calculationMode: 'AUTOMATIC', apiMethod, asrMethod: next }, { toast: null });
  };

  return (
    <SettingsScreen
      backLabel="Prayer times"
      onBack={() => goBackOr(PRAYER_TIMES_HREF)}
      title="Asr"
      body="The schools of law begin Asr at two different times. If you’re unsure, choose the one your masjid goes by."
    >
      <RadioGroup label="Asr" options={options} value={value} onChange={choose} />
      <Text variant="caption" color="inkMuted">
        Your times and reminders update as soon as you choose. Any adjustments you’ve made are kept.
      </Text>
    </SettingsScreen>
  );
}
