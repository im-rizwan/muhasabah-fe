import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { View } from 'react-native';
import { isApiError } from '@/api/errors';
import { queryKeys, referenceApi, usersApi } from '@/api/users';
import type { Country } from '@/api/types';
import { AuthScreen } from '@/components/layout/AuthScreen';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { SelectField } from '@/components/ui/SelectField';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { formatCoordinates, geocode, locate } from '@/services/location';
import { useAuthStore } from '@/store/auth';
import { useOnboardingStore, type Located } from '@/store/onboarding';
import { makeStyles } from '@/theme';
import { whereSchema } from '@/utils/validators';
import { CITY_AUTOCOMPLETE } from '@/components/web/aria';

interface Form {
  city: string;
  country: string;
}

type LocationNotice = { kind: 'found'; label: string } | { kind: 'denied' } | { kind: 'unavailable' } | null;

/** Screens 21–23: Profile 2 · Where you are. Leaving it saves the profile (POST /users/onboarding). */
export default function Where() {
  const styles = useStyles();
  const draft = useOnboardingStore.getState();
  const [countryCode, setCountryCode] = useState<string | null>(draft.countryCode);
  const [located, setLocated] = useState<Located | null>(draft.located);
  const [locating, setLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState<LocationNotice>(
    draft.located?.source === 'device' ? { kind: 'found', label: `${draft.city}, ${draft.country} · ${formatCoordinates(draft.located.latitude, draft.located.longitude)}` } : null
  );
  const [chooserOpen, setChooserOpen] = useState(false);
  const [saveError, setSaveError] = useState<unknown>(null);

  const countries = useQuery({ queryKey: queryKeys.countries, queryFn: referenceApi.countries, staleTime: Infinity });

  const { control, handleSubmit, setValue, watch, formState } = useForm<Form>({
    resolver: zodResolver(whereSchema),
    defaultValues: { city: draft.city, country: draft.country },
    reValidateMode: 'onSubmit',
  });
  const country = watch('country');

  const useLocation = async () => {
    setLocating(true);
    const result = await locate();
    setLocating(false);
    if (!result.ok) {
      setLocationNotice({ kind: result.reason });
      return;
    }
    const { place } = result;
    // Prefer the API's spelling of the country, matched by code
    const match = countries.data?.find((c) => c.code.toUpperCase() === place.countryCode?.toUpperCase());
    const countryName = match?.name ?? place.country ?? '';
    if (place.city) setValue('city', place.city);
    if (countryName) setValue('country', countryName);
    setCountryCode(place.countryCode);
    setLocated({ latitude: place.latitude, longitude: place.longitude, source: 'device' });
    setLocationNotice({
      kind: 'found',
      label: `${[place.city, countryName].filter(Boolean).join(', ')} · ${formatCoordinates(place.latitude, place.longitude)}`,
    });
  };

  const chooseCountry = (c: Country) => {
    setValue('country', c.name);
    setCountryCode(c.code);
    setChooserOpen(false);
    if (locationNotice?.kind === 'found' && c.name !== country) setLocationNotice(null);
  };

  const onContinue = handleSubmit(async (values) => {
    setSaveError(null);
    const s = useOnboardingStore.getState();
    // The device's fix holds while "Location found" is showing (editing the city or
    // country clears it). Otherwise find coordinates for the typed place: calculated
    // prayer times need them. If that fails, the profile saves without them and
    // Prayer times offers entering times by hand.
    let coords: Located | null = located?.source === 'device' && locationNotice?.kind === 'found' ? located : null;
    if (!coords) {
      const hit = await geocode(values.city, values.country);
      const samePlace = values.city === s.city && values.country === s.country;
      coords = hit ? { ...hit, source: 'geocoded' } : located?.source === 'geocoded' && samePlace ? located : null;
    }
    const age = s.age ? Number(s.age) : undefined;
    const input = {
      displayName: s.displayName,
      ...(age !== undefined ? { age } : {}),
      ...(s.sex || s.saved ? { sex: s.sex } : {}),
      city: values.city,
      country: values.country,
      ...(coords ? { latitude: round(coords.latitude), longitude: round(coords.longitude) } : {}),
    };
    try {
      const user = s.saved ? await usersApi.updateProfile(input) : await usersApi.onboard(input);
      useAuthStore.getState().setUser(user);
      s.markSaved();
    } catch (error) {
      // Already onboarded (flows.md): skip to Today
      if (isApiError(error) && error.isConflict) {
        router.replace('/today');
        return;
      }
      setSaveError(error);
      return;
    }
    s.setWhere({ city: values.city, country: values.country, countryCode, located: coords });
    router.push('/onboarding/prayer');
  });

  const options = useMemo(() => countries.data ?? [], [countries.data]);

  return (
    <>
      <AuthScreen
        navLabel="Your profile"
        onBack={() => router.back()}
        steps={{ count: 7, filled: 4, label: 'Step 4 of 7' }}
        overline="Step 4 of 7 · Where you are"
        title="Where are you based?"
        body="We use this only to work out your prayer times and the way to the Qibla. To find your city we ask a map service, without your name or account. It’s saved locked, so we can’t read it."
        footer={
          <>
            <Button variant="primary" size="lg" block loading={formState.isSubmitting} onPress={onContinue}>
              Continue
            </Button>
            <Text variant="caption" color="inkMuted" align="center">
              City and country are enough. We look up the coordinates for you.
            </Text>
          </>
        }
      >
        {locationNotice?.kind === 'found' ? (
          <Notice tone="success" icon="location" title="Location found">
            {locationNotice.label}
          </Notice>
        ) : locationNotice ? (
          // PROPOSED copy: the designs don't draw a refused or failed location
          <Notice icon="location" title={locationNotice.kind === 'denied' ? 'Location is off for Muhasabah' : 'Couldn’t find your location'}>
            {locationNotice.kind === 'denied'
              ? 'You can enter your city and country below instead, or allow location in Settings.'
              : 'You can enter your city and country below instead.'}
          </Notice>
        ) : null}
        <Button size="lg" block icon="location" loading={locating} onPress={useLocation}>
          {locationNotice?.kind === 'found' ? 'Update with my location' : 'Use my current location'}
        </Button>
        <View style={styles.divider} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
          <View style={styles.rule} />
          <Text variant="caption" color="inkMuted">
            or enter it yourself
          </Text>
          <View style={styles.rule} />
        </View>
        <Controller
          control={control}
          name="city"
          render={({ field, fieldState }) => (
            <TextField
              ref={field.ref}
              label="City"
              placeholder="e.g. Pune"
              autoComplete={CITY_AUTOCOMPLETE}
              textContentType="addressCity"
              autoCapitalize="words"
              value={field.value}
              onChangeText={(v) => {
                field.onChange(v);
                if (locationNotice?.kind === 'found') setLocationNotice(null);
              }}
              onBlur={field.onBlur}
              error={fieldState.error?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="country"
          render={({ field, fieldState }) => (
            <SelectField
              ref={field.ref as never}
              label="Country"
              placeholder="Choose your country"
              value={field.value || undefined}
              onPress={() => setChooserOpen(true)}
              error={fieldState.error?.message}
            />
          )}
        />
        {saveError ? <Notice {...fallbackNotice(saveError)} /> : null}
      </AuthScreen>

      <CountrySheet
        visible={chooserOpen}
        countries={options}
        loading={countries.isLoading}
        error={countries.error}
        selectedName={country}
        onRetry={() => countries.refetch()}
        onChoose={chooseCountry}
        onClose={() => setChooserOpen(false)}
      />
    </>
  );
}

/** 2 decimals is about 1 km: plenty for prayer times, and no more precise than needed. */
const round = (n: number) => Math.round(n * 100) / 100;

interface CountrySheetProps {
  visible: boolean;
  countries: Country[];
  loading: boolean;
  error: unknown;
  selectedName: string;
  onRetry: () => void;
  onChoose: (c: Country) => void;
  onClose: () => void;
}

/** Screen 22: the country chooser, a large sheet with search. */
function CountrySheet({ visible, countries, loading, error, selectedName, onRetry, onChoose, onClose }: CountrySheetProps) {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    return q ? countries.filter((c) => c.name.toLocaleLowerCase().includes(q)) : countries;
  }, [countries, query]);
  const selected = countries.find((c) => c.name === selectedName)?.code ?? null;

  return (
    <Sheet visible={visible} title="Country" onClose={onClose} size="large" onClosed={() => setQuery('')}>
      <TextField label="Search" placeholder="Search countries" value={query} onChangeText={setQuery} autoCorrect={false} returnKeyType="search" />
      {error ? (
        <Notice {...fallbackNotice(error)} actionLabel="Try again" onAction={onRetry} />
      ) : loading ? null : (
        <RadioGroup
          label="Country"
          value={selected}
          options={filtered.map((c) => ({ value: c.code, label: c.name }))}
          onChange={(code) => {
            const c = countries.find((x) => x.code === code);
            if (c) onChoose(c);
          }}
        />
      )}
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  divider: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  rule: { flex: 1, height: 1, backgroundColor: t.colors.line },
}));
