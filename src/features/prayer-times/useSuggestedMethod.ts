import { useQuery } from '@tanstack/react-query';
import type { AsrMethod, CalculationMethod } from '@/api/types';
import { queryKeys, referenceApi } from '@/api/users';
import { suggestedAsr, suggestedMethod } from '@/features/onboarding/prayer-methods';
import { useAuthStore } from '@/store/auth';

/** The profile's country by its code: the profile keeps its name, the suggestions need the code. */
function useCountryCode(): string | undefined {
  const country = useAuthStore((s) => s.user?.country);
  const countries = useQuery({ queryKey: queryKeys.countries, queryFn: referenceApi.countries, staleTime: Infinity, enabled: !!country });
  return countries.data?.find((c) => c.name.toLowerCase() === country?.toLowerCase())?.code;
}

/** The method suggested for the profile's country. */
export const useSuggestedMethod = (): CalculationMethod => suggestedMethod(useCountryCode());
/** Which Asr is suggested there. */
export const useSuggestedAsr = (): AsrMethod => suggestedAsr(useCountryCode());
