import { useEffect, useMemo, useState } from 'react';
import type { Country } from '@/api/types';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { Sheet } from '@/components/ui/Sheet';
import { TextField } from '@/components/ui/TextField';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { messages } from '@/utils/validators';
import { tidy } from './profile';
import { CITY_AUTOCOMPLETE } from '@/components/web/aria';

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

/**
 * Country on Profile: the onboarding step's chooser (screen 22), a large
 * sheet with search over GET /reference/countries.
 */
export function CountrySheet({ visible, countries, loading, error, selectedName, onRetry, onChoose, onClose }: CountrySheetProps) {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    return q ? countries.filter((c) => c.name.toLocaleLowerCase().includes(q)) : countries;
  }, [countries, query]);
  const selected = countries.find((c) => c.name === selectedName)?.code ?? null;

  return (
    <Sheet visible={visible} title="Country" onClose={onClose} closeButton size="large" onClosed={() => setQuery('')}>
      <TextField label="Search" placeholder="Search countries" value={query} onChangeText={setQuery} autoCorrect={false} returnKeyType="search" />
      {error && !countries.length ? (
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

interface CitySheetProps {
  visible: boolean;
  /** The city in the form when the sheet opens. */
  city: string;
  onChoose: (city: string) => void;
  onClose: () => void;
}

/** PROPOSED (the design draws City as a field that opens a chooser, not the chooser): type the city or town. */
export function CitySheet({ visible, city, onChoose, onClose }: CitySheetProps) {
  const [value, setValue] = useState(city);
  const [error, setError] = useState<string | undefined>();
  // Opens on the form's city each time
  useEffect(() => {
    if (!visible) return;
    setValue(city);
    setError(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const submit = () => {
    const next = tidy(value);
    if (next.length < 2 || next.length > 100) {
      setError(messages.cityEmpty);
      return;
    }
    onChoose(next);
  };

  return (
    <Sheet
      visible={visible}
      title="City"
      onClose={onClose}
      actions={
        <>
          <Button variant="primary" size="lg" block onPress={submit}>
            Use this city
          </Button>
          <Button size="lg" block onPress={onClose}>
            Cancel
          </Button>
        </>
      }
    >
      <TextField
        label="City or town"
        placeholder="e.g. Pune"
        autoComplete={CITY_AUTOCOMPLETE}
        textContentType="addressCity"
        autoCapitalize="words"
        autoFocus
        returnKeyType="done"
        onSubmitEditing={submit}
        value={value}
        onChangeText={(v) => {
          setValue(v);
          setError(undefined);
        }}
        helper="Used for prayer times"
        error={error}
      />
    </Sheet>
  );
}
