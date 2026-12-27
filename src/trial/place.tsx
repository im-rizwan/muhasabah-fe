import { router } from 'expo-router';
import { useState } from 'react';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { TextField } from '@/components/ui/TextField';
import { asrOptions, methodOptions, suggestedAsr, suggestedMethod } from '@/features/onboarding/prayer-methods';
import { geocode, locate } from '@/services/location';
import { usePlace, type TrialPlace } from '@/trial-app/place';

const roughly = (n: number) => Math.round(n * 100) / 100;

/** Where they are, and how their mosque works the times out: each saved as it's chosen. */
export default function Place() {
  const { place, set } = usePlace();
  const [city, setCity] = useState(place?.city ?? '');
  const [country, setCountry] = useState('');
  const [busy, setBusy] = useState<'here' | 'typed' | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  function found(at: { latitude: number; longitude: number }, name: string, countryCode: string | null) {
    const rules = countryCode && countryCode !== place?.countryCode ? { apiMethod: suggestedMethod(countryCode), asrMethod: suggestedAsr(countryCode) } : { apiMethod: place?.apiMethod ?? suggestedMethod(countryCode), asrMethod: place?.asrMethod ?? suggestedAsr(countryCode) };
    set({ latitude: roughly(at.latitude), longitude: roughly(at.longitude), city: name, countryCode: countryCode ?? place?.countryCode ?? null, ...rules });
    setCity(name);
    setProblem(null);
  }

  async function here() {
    setBusy('here');
    const result = await locate();
    setBusy(null);
    if (!result.ok) return setProblem(result.reason === 'denied' ? 'Location is off for this app. You can type your city instead.' : 'Couldn’t find your location. You can type your city instead.');
    found(result.place, result.place.city ?? 'Where you are', result.place.countryCode);
  }

  async function typed() {
    setBusy('typed');
    const hit = await geocode(city.trim(), country.trim());
    setBusy(null);
    if (!hit) return setProblem('Couldn’t find that place. Try the city and the country in English.');
    found(hit, city.trim(), null);
  }

  const change = (next: Partial<TrialPlace>) => place && set({ ...place, ...next });

  return (
    <SettingsScreen backLabel="Pause before apps" onBack={() => router.back()} title="Your place" body="Only used to work out your prayer times on this phone.">
      <Button variant="primary" size="lg" block icon="location" loading={busy === 'here'} onPress={here}>
        Use my current location
      </Button>
      <TextField label="Or your city" value={city} onChangeText={setCity} autoCapitalize="words" />
      <TextField label="Country" value={country} onChangeText={setCountry} autoCapitalize="words" />
      <Button block loading={busy === 'typed'} disabled={!city.trim() || !country.trim()} onPress={typed}>
        Find it
      </Button>
      {problem ? <Notice icon="location">{problem}</Notice> : null}
      {place ? (
        <>
          <Notice tone="success" icon="location" title={place.city}>
            The times are on the first page. Compare them with Muhasabah.
          </Notice>
          <SectionTitle>Asr</SectionTitle>
          <RadioGroup label="Asr" value={place.asrMethod} options={asrOptions(suggestedAsr(place.countryCode), null)} onChange={(asrMethod) => change({ asrMethod })} />
          <SectionTitle>Calculation method</SectionTitle>
          <RadioGroup label="Calculation method" value={place.apiMethod} options={methodOptions(suggestedMethod(place.countryCode))} onChange={(apiMethod) => change({ apiMethod })} />
        </>
      ) : null}
    </SettingsScreen>
  );
}
