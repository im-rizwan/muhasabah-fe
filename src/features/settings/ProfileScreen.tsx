import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Platform, View, type TextInput } from 'react-native';
import { ApiError } from '@/api/errors';
import type { Country, User } from '@/api/types';
import { queryKeys, referenceApi } from '@/api/users';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { useScreenInsets } from '@/components/layout/screen-insets';
import { useToastAnchorOnFocus } from '@/components/layout/toast-anchor';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Notice } from '@/components/ui/Notice';
import { SelectField } from '@/components/ui/SelectField';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { toast, useToastStore } from '@/components/ui/Toast';
import { useDelayed } from '@/features/growth/shared/useDelayed';
import { goBackOr, SETTINGS_HREF, type ProfileFrom } from '@/features/navigation';
import { usePrayerTimesConfig } from '@/features/prayer-times/queries';
import { LoadError } from '@/features/shared/LoadError';
import { useServerWaking } from '@/features/shared/server-waking';
import { geocode, locate, type LocateResult } from '@/services/location';
import { useAuthStore } from '@/store/auth';
import { makeStyles, size as sizes, space, useTheme } from '@/theme';
import { CitySheet, CountrySheet } from './PlaceSheets';
import { formOf, placeChanged, profileBody, profileErrors, tidy, type Coordinates, type ProfileErrors, type ProfileForm } from './profile';
import { useProfile, useSaveProfile } from './queries';

/** How long Save waits for the phone to look up a new city's coordinates (offline it may never answer). */
export const GEOCODE_WAIT_MS = 8_000;
/** How long "Use where I am now" waits for a fix (indoors it can take a long while): then it can't find it. */
export const LOCATE_WAIT_MS = 15_000;
// PR-Profile: the lock before "Only you can see this." is 16
const LOCK_ICON = 16;

type LocationProblem = 'denied' | 'unavailable' | null;

async function lookUp(city: string, country: string): Promise<Coordinates | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const gaveUp = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), GEOCODE_WAIT_MS);
  });
  try {
    return await Promise.race([geocode(city, country), gaveUp]);
  } finally {
    clearTimeout(timer);
  }
}

async function locateWithin(): Promise<LocateResult> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const gaveUp = new Promise<LocateResult>((resolve) => {
    timer = setTimeout(() => resolve({ ok: false, reason: 'unavailable' }), LOCATE_WAIT_MS);
  });
  try {
    return await Promise.race([locate(), gaveUp]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Settings › Profile: PR-Profile, PR-Profile-errors, PR-Profile-moved,
 * PR-Profile-saved, PR-Loading and PR-Offline. GET then PUT
 * /users/profile, with the onboarding step's checks. A new city warns that
 * prayer times will follow it from today, and is sent with its coordinates.
 * Saving waits on the device like every write; offline the toast says so.
 */
export function ProfileScreen({ from }: { from?: ProfileFrom } = {}) {
  const styles = useStyles();
  const theme = useTheme();
  const insets = useScreenInsets();
  const query = useProfile();
  const storeUser = useAuthStore((s) => s.user);
  const config = usePrayerTimesConfig();
  const countries = useQuery({ queryKey: queryKeys.countries, queryFn: referenceApi.countries, staleTime: Infinity });
  const save = useSaveProfile();

  // Offline, the server still waking from its rest, or the profile couldn't be read (even once,
  // while it tries again): the account kept on this device, which has the same fields
  const waking = useServerWaking();
  const unreadable = !query.data && (query.isError || query.failureCount > 0 || query.fetchStatus === 'paused' || waking);
  const saved: User | null = query.data ?? (unreadable ? storeUser : null);
  const savedForm = useMemo(() => formOf(saved), [saved]);

  const [edits, setEdits] = useState<Partial<ProfileForm>>({});
  const form: ProfileForm = { ...savedForm, ...edits };
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [fix, setFix] = useState<Coordinates | null>(null);
  const [locating, setLocating] = useState(false);
  const [problem, setProblem] = useState<LocationProblem>(null);
  const [saving, setSaving] = useState(false);
  /** The city Save last couldn't find on the map (its coordinates), so prayer times can't follow it yet. */
  const [notFound, setNotFound] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'country' | 'city' | null>(null);
  /** Bumped by each "Use where I am now", and when the screen closes: a fix for an older ask is dropped. */
  const locateAsk = useRef(0);
  useEffect(
    () => () => {
      locateAsk.current += 1;
    },
    []
  );
  /** The toast the last Save showed: a second Save with nothing new doesn't show another over it. */
  const saveToast = useRef<number | null>(null);
  const nameRef = useRef<TextInput>(null);
  const ageRef = useRef<TextInput>(null);

  const showLoading = useDelayed(!saved && query.isPending);
  // Toasts sit just above where Save is drawn (PR-Profile-saved)
  useToastAnchorOnFocus(insets.bottom + space[6] + sizes.controlLg + space[4]);

  // Back goes where it was opened from (Prayer times' Location and "Add your city", or Settings)
  const backLabel = from === 'prayer-times' ? 'Prayer times' : 'Settings';
  const back = () => goBackOr(from === 'prayer-times' ? '/prayer-times' : SETTINGS_HREF);

  if (!saved) {
    return (
      <SettingsScreen backLabel={backLabel} onBack={back} title="Profile">
        {query.isError ? (
          <LoadError what="your profile" error={query.error} onRetry={() => void query.refetch()} />
        ) : showLoading ? (
          <>
            <View style={styles.skeleton}>
              <Skeleton width="35%" height={12} radius={theme.radius.xs} delay={0.2} />
              <Skeleton height={60} radius={theme.radius.md} delay={0.25} />
              <Skeleton height={60} radius={theme.radius.md} delay={0.3} />
              <Skeleton height={60} radius={theme.radius.md} delay={0.35} />
              <Skeleton height={60} radius={theme.radius.md} delay={0.4} />
            </View>
            <Text variant="caption" color="inkMuted" align="center" accessibilityRole="progressbar" accessibilityLiveRegion="polite">
              Loading
            </Text>
          </>
        ) : null}
      </SettingsScreen>
    );
  }

  const edit = (patch: Partial<ProfileForm>) => {
    setEdits((e) => ({ ...e, ...patch }));
    setErrors((e) => {
      const next = { ...e };
      for (const k of Object.keys(patch)) delete next[k as keyof ProfileErrors];
      return next;
    });
  };

  const moved = placeChanged(savedForm, form) && !!tidy(form.city);
  // Times they enter by hand don't follow a city
  const timesFollowCity = config.data?.calculationMode !== 'MANUAL';
  // A city saved without coordinates (looked up offline, on web, or not found): Prayer times asks
  // for the city and sends them here, so Save looks it up again
  const coordsMissing = saved.latitude == null || saved.longitude == null;
  const placeKnown = !!tidy(form.city) && !!tidy(form.country);
  const lookUpOnSave = !fix && placeKnown && (placeChanged(savedForm, form) || coordsMissing);
  const shownNotFound = notFound !== null && notFound === tidy(form.city) && coordsMissing && !fix && timesFollowCity ? notFound : null;
  const needsFinding = !shownNotFound && !moved && !fix && coordsMissing && placeKnown && timesFollowCity;

  const chooseCountry = (c: Country) => {
    setSheet(null);
    if (c.name === form.country) return;
    // The old city isn't in the new country: they choose one there
    edit({ country: c.name, city: '' });
    setFix(null);
    setNotFound(null);
  };

  const chooseCity = (city: string) => {
    setSheet(null);
    // The same city again, still not found: back to "Save to look it up"
    setNotFound(null);
    if (city === form.city) return;
    edit({ city });
    setFix(null);
  };

  const locateMe = async () => {
    setProblem(null);
    setLocating(true);
    const ask = ++locateAsk.current;
    const result = await locateWithin();
    // Left meanwhile: nothing to fill in
    if (ask !== locateAsk.current) return;
    setLocating(false);
    if (!result.ok || !result.place.city) {
      setProblem(result.ok ? 'unavailable' : result.reason);
      return;
    }
    const { place } = result;
    // The API's spelling of the country, matched by its code
    const match = countries.data?.find((c) => c.code.toUpperCase() === place.countryCode?.toUpperCase());
    edit({ city: place.city!, country: match?.name ?? place.country ?? form.country });
    setFix({ latitude: place.latitude, longitude: place.longitude });
    setNotFound(null);
  };

  const onSave = async () => {
    // Save waits while the phone finds where it is (the button is disabled meanwhile)
    if (locating) return;
    const found = profileErrors(form);
    setErrors(found);
    if (found.displayName) return nameRef.current?.focus();
    if (found.age) return ageRef.current?.focus();
    if (found.city) return setSheet('city');
    let coords = fix;
    let lost = false;
    // A typed place, or a saved city that has none: look up its coordinates, so prayer times
    // follow it. Without them the server forgets the old place's, and Prayer times asks for the
    // city again.
    if (lookUpOnSave) {
      setSaving(true);
      coords = await lookUp(tidy(form.city), tidy(form.country)).catch(() => null);
      setSaving(false);
      lost = !coords;
    }
    const body = profileBody(saved, form, coords);
    const showing = useToastStore.getState().current;
    // A second tap with nothing new while the last Save's toast is still up: nothing more to say
    const repeat = !!showing && showing.id === saveToast.current;
    if (body) save(saved, body);
    // PROPOSED: Save with nothing to send never says it saved
    else if (!repeat && (!lost || !timesFollowCity)) toast.show({ message: 'No changes to save' });
    const after = useToastStore.getState().current;
    if (after && after.id !== showing?.id) saveToast.current = after.id;
    else if (!repeat) saveToast.current = null;
    setNotFound(lost ? tidy(form.city) : null);
    setEdits({});
    setFix(null);
    setProblem(null);
  };

  const countryOptions = countries.data ?? [];
  const countriesError = countries.error ?? (countries.fetchStatus === 'paused' && !countries.data ? new ApiError(0, 'NETWORK_ERROR', 'Offline') : null);

  return (
    <>
      <SettingsScreen backLabel={backLabel} onBack={back} title="Profile">
        <View style={styles.group}>
          <TextField
            ref={nameRef}
            label="Your name"
            autoComplete="name"
            textContentType="name"
            autoCapitalize="words"
            returnKeyType="next"
            onSubmitEditing={() => ageRef.current?.focus()}
            value={form.displayName}
            onChangeText={(displayName) => edit({ displayName })}
            helper="How Muhasabah greets you"
            error={errors.displayName}
          />
          <TextField
            ref={ageRef}
            label="Age (optional)"
            keyboardType="number-pad"
            inputMode="numeric"
            maxLength={3}
            returnKeyType="done"
            value={form.age}
            onChangeText={(age) => edit({ age })}
            error={errors.age}
          />
        </View>

        <View style={styles.group}>
          <Text variant="overline" color="inkMuted" accessibilityRole="header">
            Where you live
          </Text>
          <SelectField label="Country" icon="globe" value={form.country || undefined} placeholder="Choose your country" onPress={() => setSheet('country')} />
          <SelectField
            label="City"
            icon="location"
            value={form.city || undefined}
            placeholder="Choose your city"
            helper="Used for prayer times"
            error={errors.city}
            onPress={() => setSheet('city')}
          />
          <Button variant="quiet" size="sm" icon="location" loading={locating} onPress={() => void locateMe()} style={styles.here}>
            Use where I am now
          </Button>
          {problem ? (
            // PROPOSED, as on the onboarding step: the designs don't draw a refused or failed location
            <Notice
              icon="location"
              title={problem === 'denied' ? 'Location is off for Muhasabah' : 'Couldn’t find your location'}
              // The phone's own settings, where location is allowed (the web has no such page)
              {...(problem === 'denied' && Platform.OS !== 'web' ? { actionLabel: 'Open phone Settings', onAction: () => void Linking.openSettings().catch(() => undefined) } : {})}
            >
              {problem === 'denied'
                ? 'You can choose your city and country above instead, or allow location in your phone’s Settings.'
                : 'You can choose your city and country above instead.'}
            </Notice>
          ) : null}
        </View>

        {shownNotFound ? (
          // PROPOSED: the designs don't draw a city that couldn't be looked up
          <Notice icon="location" title={`We couldn’t find ${shownNotFound} on the map`}>
            Prayer times need it: try again when you’re online, or use where you are now.
          </Notice>
        ) : needsFinding ? (
          // PROPOSED: a city saved without coordinates (Prayer times' "Add your city" leads here)
          <Notice icon="location" title={`We still need to find ${tidy(form.city)} on the map`}>
            Calculated prayer times depend on where your city is. Save to look it up, or use where you are now.
          </Notice>
        ) : null}

        {moved && timesFollowCity ? (
          <Notice title={`Prayer times will move to ${tidy(form.city)}`}>
            {`Your times are worked out from your city. When you save, they’ll follow ${tidy(form.city)} from today. Days you’ve already logged stay as they are.`}
          </Notice>
        ) : null}

        <View style={styles.privacy}>
          <Icon name="lock" size={LOCK_ICON} color="inkMuted" />
          <Text variant="caption" color="inkMuted" style={styles.privacyText}>
            Only you can see this.
          </Text>
        </View>

        <View style={styles.actions}>
          <Button variant="primary" size="lg" block loading={saving} disabled={locating} onPress={() => void onSave()}>
            Save changes
          </Button>
        </View>
      </SettingsScreen>

      <CountrySheet
        visible={sheet === 'country'}
        countries={countryOptions}
        loading={countries.isLoading}
        error={countriesError}
        selectedName={form.country}
        onRetry={() => void countries.refetch()}
        onChoose={chooseCountry}
        onClose={() => setSheet(null)}
      />
      <CitySheet visible={sheet === 'city'} city={form.city} onChoose={chooseCity} onClose={() => setSheet(null)} />
    </>
  );
}

const useStyles = makeStyles((t) => ({
  group: { gap: t.space[4] },
  skeleton: { gap: t.space[2] },
  here: { alignSelf: 'center' },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: t.space[1] },
  privacyText: { flexShrink: 1 },
  actions: { gap: t.space[2], paddingBottom: t.space[6] },
}));
