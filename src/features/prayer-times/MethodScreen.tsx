import { useMemo } from 'react';
import type { CalculationMethod } from '@/api/types';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { Text } from '@/components/ui/Text';
import { methodOptions } from '@/features/onboarding/prayer-methods';
import { goBackOr } from '@/features/navigation';
import { PRAYER_TIMES_HREF } from '@/features/today/routes';
import { useOfflineMutation } from '@/sync';
import { savePrayerConfig } from './mutations';
import { usePrayerTimesConfig } from './queries';
import { useSuggestedMethod } from './useSuggestedMethod';

/**
 * PT-Method: the six methods, the one suggested for the profile's country
 * first. Choosing saves at once (PUT /prayer-times/config); adjustments are
 * kept by the API.
 */
export function MethodScreen() {
  const config = usePrayerTimesConfig();
  const suggested = useSuggestedMethod();
  const options = useMemo(() => methodOptions(suggested), [suggested]);
  const save = useOfflineMutation(savePrayerConfig);
  const value = config.data?.calculationMode === 'AUTOMATIC' ? config.data.apiMethod : null;

  const choose = (apiMethod: CalculationMethod) => {
    if (apiMethod === value) return;
    save.mutate({ calculationMode: 'AUTOMATIC', apiMethod }, { toast: null });
  };

  return (
    <SettingsScreen
      backLabel="Prayer times"
      onBack={() => goBackOr(PRAYER_TIMES_HREF)}
      title="Calculation method"
      body="Methods differ mostly in the angle used for Fajr and Isha. If you’re unsure, keep the one suggested for where you live."
    >
      <RadioGroup label="Calculation method" options={options} value={value ?? null} onChange={choose} />
      <Text variant="caption" color="inkMuted">
        Your times update as soon as you choose. Any adjustments you’ve made are kept.
      </Text>
    </SettingsScreen>
  );
}
