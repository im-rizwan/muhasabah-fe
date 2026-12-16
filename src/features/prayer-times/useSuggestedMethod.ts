import { useQuery } from '@tanstack/react-query';
import type { CalculationMethod } from '@/api/types';
import { queryKeys, referenceApi } from '@/api/users';
import { suggestedMethod } from '@/features/onboarding/prayer-methods';
import { useAuthStore } from '@/store/auth';

/** The method suggested for the profile's country (the profile keeps the country's name, the suggestion needs its code). */
export function useSuggestedMethod(): CalculationMethod {
  const country = useAuthStore((s) => s.user?.country);
  const countries = useQuery({ queryKey: queryKeys.countries, queryFn: referenceApi.countries, staleTime: Infinity, enabled: !!country });
  const code = countries.data?.find((c) => c.name.toLowerCase() === country?.toLowerCase())?.code;
  return suggestedMethod(code);
}
