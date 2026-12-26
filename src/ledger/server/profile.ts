import { z } from 'zod';
import type { AsrMethod, CalculationMethod } from '@/api/schemas';
import { addDays, weekday } from '@/features/rhythm/dates';
import type { Day } from '@/features/shared/dates';
import { CHOICES, COUNTRIES, SURAHS } from '../catalogue';
import type { PrayerKey, ProfileRecord, TimesRecord } from '../record';
import type { SunRules } from '../sun';
import { ok, Refusal, route, wrong, type Route } from './answers';
import * as is from './checks';
import type { Desk } from './desk';
import { choiceRow } from './rows';

/** The person, where they are, and the prayer times that follow from it. And what is the same for everyone. */

const NAME = /^[\p{L}\p{M}\s'’\-\u200C]+$/u;
const oneSpace = (v: string) => v.replace(/\s+/g, ' ');
const displayName = z
  .string()
  .trim()
  .min(2, 'Display name must be at least 2 characters')
  .max(50, 'Display name must be at most 50 characters')
  .regex(NAME, 'Display name can only contain letters, spaces, hyphens, and apostrophes')
  .transform(oneSpace);
const place = (what: string) => z.string().trim().min(2, `${what} must be at least 2 characters`).max(100, `${what} must be at most 100 characters`).transform(oneSpace);
const sex = z.enum(['MALE', 'FEMALE']);
const AGE = 'Age must be between 13 and 120';
const age = z.number().int('Age must be a whole number').min(13, AGE).max(120, AGE);
const between = (name: string, most: number) => z.number().min(-most, `${name} must be between -${most} and ${most}`).max(most, `${name} must be between -${most} and ${most}`);
const where = { latitude: between('Latitude', 90).optional(), longitude: between('Longitude', 180).optional() };
const together = (d: { latitude?: number; longitude?: number }) => (d.latitude === undefined) === (d.longitude === undefined);
const bothOrNone = { message: 'latitude and longitude must be provided together', path: ['latitude'] };
const profileChange = z
  .object({ displayName: displayName.optional(), age: age.nullable().optional(), birthDate: is.birthDay.nullable().optional(), sex: sex.nullable().optional(), timeAhead: z.boolean().optional(), city: place('City').optional(), country: place('Country').optional(), ...where })
  .refine(together, bothOrNone);
const onboarding = z.object({ displayName, age: age.optional(), sex: sex.nullable().optional(), city: place('City'), country: place('Country'), ...where }).refine(together, bothOrNone);

const KEYS: readonly PrayerKey[] = ['fajr', 'zuhr', 'asr', 'maghrib', 'isha'];
const each = <T>(of: (key: PrayerKey) => T) => Object.fromEntries(KEYS.map((k) => [k, of(k)])) as Record<PrayerKey, T>;
const clock = z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Invalid time format. Use HH:MM');
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const ownTimes = z.object({ fajr: clock, zuhr: clock, asr: clock, maghrib: clock, isha: clock }).superRefine((t, ctx) => {
  const order = ['fajr', 'zuhr', 'asr', 'maghrib'] as const;
  for (let i = 1; i < order.length; i++) if (minutes(t[order[i]!]) <= minutes(t[order[i - 1]!])) ctx.addIssue({ code: 'custom', path: [order[i]!], message: `${order[i]} must be later than ${order[i - 1]}` });
  // Isha comes after Maghrib, or after midnight but before Fajr, as far north in summer
  if (minutes(t.isha) <= minutes(t.maghrib) && minutes(t.isha) >= minutes(t.fajr)) ctx.addIssue({ code: 'custom', path: ['isha'], message: 'isha must be later than maghrib, or after midnight and before fajr' });
});
const timesConfig = z
  .object({ calculationMode: z.enum(['AUTOMATIC', 'MANUAL']), apiMethod: z.enum(['MWL', 'ISNA', 'EGYPT', 'MAKKAH', 'KARACHI', 'TEHRAN']).optional().nullable(), asrMethod: z.enum(['STANDARD', 'HANAFI']).optional(), manualTimes: ownTimes.optional().nullable() })
  .refine((d) => (d.calculationMode === 'AUTOMATIC' ? !!d.apiMethod : !!d.manualTimes), { message: 'For AUTOMATIC mode, apiMethod is required. For MANUAL mode, manualTimes is required.' });
const adjustment = z.number().int('Adjustment must be an integer').min(-15, 'Adjustment cannot be less than -15 minutes').max(15, 'Adjustment cannot be more than +15 minutes').optional();
const adjustments = z.object({ fajrAdjustment: adjustment, zuhrAdjustment: adjustment, asrAdjustment: adjustment, maghribAdjustment: adjustment, ishaAdjustment: adjustment });

const iso = (ms: number) => new Date(ms).toISOString();
const upper = (key: PrayerKey) => key[0]!.toUpperCase() + key.slice(1);
const shifted = (time: string, by: number) => {
  const total = (minutes(time) + by + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

/** The day's times somewhere, "HH:MM" in that place's own time zone. */
export type SkyTimes = (at: { latitude: number; longitude: number; timezone: string | null }, rules: SunRules, day: Day) => Record<PrayerKey | 'sunrise', string>;

/** What the phone knows of the world: the time zone of a place, and the sky over it. */
export interface World {
  zoneOf: (latitude: number, longitude: number, country: string | null) => string;
  times: SkyTimes;
}

/** One for each zone: making one is slow on a phone, and every request asks for the day. */
const calendars = new Map<string, Intl.DateTimeFormat>();
function calendarIn(timezone: string): Intl.DateTimeFormat {
  const held = calendars.get(timezone) ?? new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' });
  calendars.set(timezone, held);
  return held;
}

/** The person's own day where they are. */
export function dayIn(timezone: string | null, now: number): Day {
  try {
    if (timezone) return calendarIn(timezone).format(new Date(now));
  } catch {
    // A zone this device doesn't know
  }
  return iso(now).slice(0, 10);
}

export function profileRoutes(desk: Desk, world: World): Route[] {
  const { ledger } = desk;
  const view = () => {
    const p = ledger.profile();
    const account = desk.account();
    return {
      ...account, displayName: p.name, age: p.age, birthDate: p.born && `${p.born}T00:00:00.000Z`, sex: p.sex ?? null, timeAhead: p.timeAhead, city: p.city, country: p.country, isOnboarded: p.onboarded,
      latitude: p.latitude, longitude: p.longitude, timezone: p.timezone, ...(p.changed ? { updatedAt: iso(p.changed) } : null),
    };
  };
  const set = (change: Partial<ProfileRecord>) => ledger.about.set('me', { ...ledger.profile(), ...change, changed: desk.now() });
  const placed = (latitude: number | undefined, longitude: number | undefined, country: string | null): Partial<ProfileRecord> => (latitude === undefined || longitude === undefined ? {} : { latitude, longitude, timezone: world.zoneOf(latitude, longitude, country) });

  const NOT_SET = 'Prayer times not configured. Please enable prayer times with location access.';
  const times = (missing: string): TimesRecord => {
    const t = ledger.profile().times;
    if (!t) throw new Refusal(404, missing);
    return t;
  };
  const config = () => {
    const t = times(NOT_SET);
    return {
      id: t.id, userId: desk.userId, calculationMode: t.automatic ? 'AUTOMATIC' : 'MANUAL', apiMethod: t.method, asrMethod: t.asr ?? null,
      ...Object.fromEntries(KEYS.map((k) => [`manual${upper(k)}`, t.own?.[k] ?? null])), ...Object.fromEntries(KEYS.map((k) => [`${k}Adjustment`, t.adjust[k]])),
      lastFetchedAt: null, createdAt: iso(t.at), updatedAt: iso(t.changed),
    };
  };
  const setTimes = (t: Omit<TimesRecord, 'changed'>) => set({ times: { ...t, changed: desk.now() } });
  const today = (t: TimesRecord) => {
    const { latitude, longitude, timezone } = ledger.profile();
    const day = dayIn(timezone, desk.now());
    const answer = (on: Record<PrayerKey, string>, sunrise: string | null, tomorrowFajr: string, source: string) => ({ date: day, ...on, sunrise, source, tomorrowFajr, jumuah: weekday(day) === 5 ? on.zuhr : null, timezone, stale: false });
    if (!t.automatic) {
      if (!t.own) throw wrong('Manual prayer times are incomplete. Please configure all 5 prayer times.');
      return answer(t.own, null, t.own.fajr, 'MANUAL');
    }
    if (latitude === null || longitude === null) throw wrong('User location not set. Please enable location access.');
    const on = (d: Day) => world.times({ latitude, longitude, timezone }, { apiMethod: (t.method ?? 'MWL') as CalculationMethod, asrMethod: t.asr as AsrMethod | null }, d);
    const sky = on(day);
    return answer(each((k) => shifted(sky[k], t.adjust[k])), sky.sunrise, shifted(on(addDays(day, 1)).fajr, t.adjust.fajr), 'API');
  };

  return [
    route('GET /users/profile', {}, () => ok(view())),
    route('PUT /users/profile', { body: profileChange }, ({ body }) => {
      const p = ledger.profile();
      const sent = body as z.infer<typeof profileChange>;
      const moved = (sent.city !== undefined && sent.city !== p.city) || (sent.country !== undefined && sent.country !== p.country);
      set({
        ...(sent.displayName !== undefined ? { name: sent.displayName } : null), ...(sent.age !== undefined ? { age: sent.age } : null), ...(sent.birthDate !== undefined ? { born: sent.birthDate } : null), ...(sent.sex !== undefined ? { sex: sent.sex } : null),
        ...(sent.timeAhead !== undefined ? { timeAhead: sent.timeAhead } : null), ...(sent.city !== undefined ? { city: sent.city } : null), ...(sent.country !== undefined ? { country: sent.country } : null),
        // A new city without its coordinates would keep the old one's, and the times with it
        ...(sent.latitude === undefined && moved ? { latitude: null, longitude: null, timezone: null } : placed(sent.latitude, sent.longitude, sent.country ?? p.country)),
      });
      return ok(view(), 'Profile updated successfully');
    }),
    route('GET /users/onboarding/status', {}, () => ok({ isOnboarded: ledger.profile().onboarded })),
    route('POST /users/onboarding', { body: onboarding }, ({ body }) => {
      const sent = body as z.infer<typeof onboarding>;
      if (ledger.profile().onboarded) throw new Refusal(409, 'User has already completed onboarding');
      set({ name: sent.displayName, ...(sent.age !== undefined ? { age: sent.age } : null), ...(sent.sex ? { sex: sent.sex } : null), city: sent.city, country: sent.country, onboarded: true, ...placed(sent.latitude, sent.longitude, sent.country) });
      return ok(view(), 'Onboarding completed successfully');
    }),

    route('GET /prayer-times/config', {}, () => ok(config(), 'Prayer time configuration retrieved successfully')),
    route('PUT /prayer-times/config', { body: timesConfig }, ({ body }) => {
      const sent = body as z.infer<typeof timesConfig>;
      const { latitude, longitude, times: was } = ledger.profile();
      const automatic = sent.calculationMode === 'AUTOMATIC';
      if (automatic && (latitude === null || longitude === null)) throw wrong('Location is required for automatic prayer times. Please enable location access.');
      const base = was ?? { id: desk.newId(), at: desk.now(), adjust: each(() => 0) };
      setTimes({ ...base, automatic, method: automatic || !was ? (sent.apiMethod ?? 'MWL') : null, asr: sent.asrMethod ?? was?.asr ?? null, own: automatic ? null : sent.manualTimes! });
      return ok(config(), 'Prayer time configuration updated successfully');
    }),
    route('PATCH /prayer-times/adjustments', { body: adjustments }, ({ body }) => {
      const t = times('Prayer times configuration not found. Please configure first.');
      if (!t.automatic) throw wrong('Adjustments can only be applied in automatic prayer time mode.');
      setTimes({ ...t, adjust: each((k) => body[`${k}Adjustment`] ?? t.adjust[k]) });
      return ok(config(), 'Prayer time adjustments updated successfully');
    }),
    route('GET /prayer-times/today', {}, () => ok(today(times(NOT_SET)), "Today's prayer times retrieved successfully")),
    route('POST /prayer-times/refresh', {}, () => {
      const t = times('Prayer times configuration not found.');
      if (!t.automatic) throw wrong('Manual prayer times cannot be refreshed from API.');
      return ok(today(t), 'Prayer times refreshed successfully');
    }),

    ...([
      ['prayer-statuses', 'Prayer statuses'], ['quran-activity-types', 'Quran activity types'], ['task-priorities', 'Task priorities'], ['task-statuses', 'Task statuses'], ['fitness-intensities', 'Fitness intensities'],
    ] as const).map(([name, label]) => route(`GET /reference/${name}`, {}, () => ok(CHOICES[name].map((c) => choiceRow(name, c.id)), `${label} retrieved successfully`))),
    route('GET /reference/surahs', {}, () => ok(SURAHS, 'Surahs retrieved successfully')),
    route('GET /reference/countries', {}, () => ok(COUNTRIES, 'Countries retrieved successfully')),
  ];
}
