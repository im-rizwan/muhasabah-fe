import { ApiError } from '@/api/errors';
import { prayerTimesApi, type PrayerTimesConfig, type TodayPrayerTimes } from '@/api/prayer-times';
import { adjustDetail } from '../AdjustScreen';
import { timesCache } from '../device-cache';
import { adjustmentsOf, calculatedTimes, manualTimesOf, savePrayerAdjustments, savePrayerConfig } from '../mutations';
import { fetchTodayTimes, timesProblem } from '../queries';
import { adjustedCount, cardColumns, footnote, manualOrderErrors, methodForSwitch, missingManual, pageKind, serviceDownBody } from '../state';
import { adjustmentLabel, clockOf, displayTime, fromMinutes, shiftTime, toMinutes } from '../time';
import { timesForDay } from '@/features/today/SalahDay';

jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('@expo-google-fonts/amiri', () => ({ Amiri_400Regular: 1 }));
jest.mock('@expo-google-fonts/figtree', () => ({ Figtree_400Regular: 1, Figtree_500Medium: 1, Figtree_600SemiBold: 1 }));
jest.mock('@expo-google-fonts/newsreader', () => ({ Newsreader_400Regular: 1, Newsreader_400Regular_Italic: 1, Newsreader_500Medium: 1 }));

const config: PrayerTimesConfig = {
  id: 'c',
  calculationMode: 'AUTOMATIC',
  apiMethod: 'KARACHI',
  asrMethod: null,
  manualFajr: null,
  manualZuhr: null,
  manualAsr: null,
  manualMaghrib: null,
  manualIsha: null,
  fajrAdjustment: 2,
  zuhrAdjustment: 0,
  asrAdjustment: -5,
  maghribAdjustment: 0,
  ishaAdjustment: 10,
  lastFetchedAt: '2026-12-14T06:02:00',
};
const today: TodayPrayerTimes = {
  date: '2026-12-14',
  fajr: '05:38',
  zuhr: '12:33',
  asr: '15:42',
  maghrib: '18:04',
  isha: '19:32',
  sunrise: '06:55',
  tomorrowFajr: '05:39',
  jumuah: null,
  timezone: 'Asia/Kolkata',
  stale: false,
  source: 'API',
};

describe('time helpers', () => {
  it('parses, wraps and shows AM and PM without a leading zero', () => {
    expect(toMinutes('05:38')).toBe(338);
    expect(toMinutes('5:3')).toBeNaN();
    expect(fromMinutes(-5)).toBe('23:55');
    expect(fromMinutes(1445)).toBe('00:05');
    expect(displayTime('05:38')).toBe('5:38\u00a0AM');
    expect(displayTime(null)).toBe('');
    expect(shiftTime('23:58', 5)).toBe('00:03');
  });

  it('labels adjustments with a true minus', () => {
    expect(adjustmentLabel(2)).toBe('+2');
    expect(adjustmentLabel(-10)).toBe('−10');
    expect(adjustmentLabel(0)).toBe('');
    expect(clockOf('2026-12-14T06:02:00')).toBe('6:02\u00a0AM');
    expect(clockOf('nope')).toBe('');
  });
});

describe('PT-Settings state', () => {
  const base = { localMode: null, config, configError: null, timesError: null, hasTimes: true, hasLocation: true };

  it('picks the page to draw from config and errors', () => {
    expect(pageKind(base)).toBe('calculated');
    expect(pageKind({ ...base, config: undefined })).toBe('loading');
    expect(pageKind({ ...base, config: undefined, configError: new ApiError(404, 'NOT_FOUND', '') })).toBe('notSet');
    expect(pageKind({ ...base, config: undefined, configError: new ApiError(500, 'INTERNAL_ERROR', '') })).toBe('error');
    expect(pageKind({ ...base, config: { ...config, calculationMode: 'MANUAL' } })).toBe('manual');
    expect(pageKind({ ...base, hasTimes: false, timesError: new ApiError(400, 'VALIDATION_ERROR', '') })).toBe('noLocation');
    // A mode chosen here and not sent yet
    expect(pageKind({ ...base, localMode: 'AUTOMATIC', hasLocation: false })).toBe('noLocation');
    expect(pageKind({ ...base, localMode: 'MANUAL' })).toBe('manual');
  });

  it('offline before the settings loaded: the mode the device’s times came from, else the error Notice', () => {
    const offline = { ...base, config: undefined, configPaused: true };
    expect(pageKind({ ...offline, timesSource: 'API' })).toBe('calculated');
    expect(pageKind({ ...offline, timesSource: 'MANUAL' })).toBe('manual');
    expect(pageKind({ ...offline, hasTimes: false })).toBe('error');
    // Still loading online
    expect(pageKind({ ...offline, configPaused: false })).toBe('loading');
  });

  it('turns 404, 400 and 503 into states; a 400 by hand means a time is missing', () => {
    expect(timesProblem(null)).toBeNull();
    expect(timesProblem(new ApiError(404, 'NOT_FOUND', ''))).toBe('notSet');
    expect(timesProblem(new ApiError(400, 'VALIDATION_ERROR', ''), 'AUTOMATIC')).toBe('noLocation');
    expect(timesProblem(new ApiError(400, 'VALIDATION_ERROR', ''), 'MANUAL')).toBe('manualIncomplete');
    expect(timesProblem(new ApiError(503, 'SERVICE_UNAVAILABLE', ''))).toBe('serviceDown');
    expect(timesProblem(new Error('x'))).toBe('other');
  });

  it('draws the card’s columns and words', () => {
    const cols = cardColumns(today, adjustmentsOf(config));
    expect(cols[0]).toEqual({ key: 'fajr', label: 'Fajr', at: '5:38\u00a0AM', time: '5:38', half: 'AM', adj: '+2' });
    expect(cols[2]!.adj).toBe('−5');
    expect(adjustedCount(adjustmentsOf(config))).toBe('3 adjusted');
    expect(adjustedCount(adjustmentsOf(undefined))).toBe('');
    expect(footnote('2026-12-14T06:02:00', false)).toBe('Calculated · updated at 6:02\u00a0AM · pull down to update');
    expect(footnote('2026-12-14T06:02:00', true)).toBe('Calculated · last updated at 6:02\u00a0AM');
    // the web has an Update button in place of the gesture
    expect(footnote('2026-12-14T06:02:00', false, false)).toBe('Calculated · updated at 6:02\u00a0AM');
    expect(footnote('2026-12-14T06:02:00', true, false)).toBe('Calculated · last updated at 6:02\u00a0AM');
    expect(footnote(null, false, false)).toBe('Calculated');
  });

  it('PT-Service-down copy, with yesterday’s times worded as the flow says', () => {
    expect(serviceDownBody('6:02\u00a0AM', false)).toBe('Showing the times worked out at 6:02\u00a0AM today. They’ll update by themselves.');
    expect(serviceDownBody('6:02\u00a0AM', true)).toBe('Yesterday’s times, usually within a minute or two.');
  });

  it('PT-Manual-incomplete: what’s missing and the Notice title', () => {
    const one = missingManual({ fajr: '05:12', zuhr: '12:40', asr: '16:05', maghrib: '18:20', isha: null });
    expect(one).toMatchObject({ complete: false, title: 'One time to go' });
    expect(one.missing.map((m) => m.label)).toEqual(['Isha']);
    expect(missingManual({ fajr: null, zuhr: null, asr: '16:05', maghrib: '18:20', isha: '19:45' }).title).toBe('Two times to go');
  });

  it('hand-entered times must be in order, as the server checks them (review note 4)', () => {
    const ok = { fajr: '05:12', zuhr: '12:40', asr: '16:05', maghrib: '18:20', isha: '19:45' };
    expect(manualOrderErrors(ok)).toEqual({});
    // Isha after midnight, before Fajr, is allowed (high latitudes in summer)
    expect(manualOrderErrors({ ...ok, isha: '00:30' })).toEqual({});
    // "08:00" typed for 8 pm: between Fajr and Maghrib
    expect(manualOrderErrors({ ...ok, isha: '08:00' })).toEqual({ isha: 'Isha needs to be after Maghrib' });
    expect(manualOrderErrors({ ...ok, isha: '18:20' })).toEqual({ isha: 'Isha needs to be after Maghrib' });
    expect(manualOrderErrors({ ...ok, zuhr: '05:00' })).toEqual({ zuhr: 'Dhuhr needs to be after Fajr' });
    expect(manualOrderErrors({ ...ok, asr: '12:40' })).toEqual({ asr: 'Asr needs to be after Dhuhr' });
    expect(manualOrderErrors({ ...ok, maghrib: '04:00' })).toEqual({ maghrib: 'Maghrib needs to be after Asr' });
    // Nothing to compare while a time is missing
    expect(manualOrderErrors({ ...ok, zuhr: null, asr: '04:00' })).toEqual({});
  });

  it('switching to calculated keeps the last method, else the suggested one', () => {
    expect(methodForSwitch('MWL', 'KARACHI')).toBe('MWL');
    expect(methodForSwitch(null, 'KARACHI')).toBe('KARACHI');
  });
});

describe('PT-Adjust', () => {
  it('shows calculated → new time', () => {
    expect(adjustDetail('05:36', 2)).toBe('Calculated 5:36\u00a0AM · now 5:38\u00a0AM');
    expect(adjustDetail('12:33', 0)).toBe('12:33\u00a0PM');
    expect(adjustDetail(undefined, 3)).toBe('');
  });

  it('works out the calculated times from the adjusted ones (/today is adjusted)', () => {
    expect(calculatedTimes(today, config)).toEqual({ fajr: '05:36', zuhr: '12:33', asr: '15:47', maghrib: '18:04', isha: '19:22' });
    expect(calculatedTimes(undefined, config)).toBeNull();
  });

  it('PATCH sends the five adjustments and moves today’s times at once', () => {
    const adjustments = { fajrAdjustment: 0, zuhrAdjustment: 0, asrAdjustment: 0, maghribAdjustment: 0, ishaAdjustment: 15 };
    const calculated = calculatedTimes(today, config);
    expect(savePrayerAdjustments.request({ adjustments, calculated }, { clientId: 'x' })).toEqual({
      method: 'PATCH',
      path: '/prayer-times/adjustments',
      body: adjustments,
    });
    const onToday = savePrayerAdjustments.optimistic![1]!;
    expect(onToday.update(today, { adjustments, calculated }, { clientId: 'x' })).toMatchObject({ fajr: '05:36', asr: '15:47', isha: '19:37' });
  });
});

describe('savePrayerConfig', () => {
  const [onConfig, onToday] = savePrayerConfig.optimistic!;
  const manualTimes = { fajr: '05:12', zuhr: '12:40', asr: '16:05', maghrib: '18:20', isha: '19:45' };

  it('by hand: all five times, which are today’s times straight away', () => {
    const next = onConfig!.update(config, { calculationMode: 'MANUAL', manualTimes }, { clientId: 'x' }) as PrayerTimesConfig;
    expect(manualTimesOf(next)).toEqual(manualTimes);
    expect(next).toMatchObject({ calculationMode: 'MANUAL', fajrAdjustment: 2 });
    expect(onToday!.update(today, { calculationMode: 'MANUAL', manualTimes }, { clientId: 'x' })).toMatchObject({ ...manualTimes, source: 'MANUAL' });
  });

  it('calculated: clears hand-entered times, keeps adjustments', () => {
    const manual = { ...config, calculationMode: 'MANUAL' as const, manualFajr: '05:12' };
    const next = onConfig!.update(manual, { calculationMode: 'AUTOMATIC', apiMethod: 'MWL' }, { clientId: 'x' }) as PrayerTimesConfig;
    expect(next).toMatchObject({ calculationMode: 'AUTOMATIC', apiMethod: 'MWL', manualFajr: null, ishaAdjustment: 10 });
  });
});

describe('fetchTodayTimes', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    timesCache.clear();
  });

  it('keeps a copy on the device, and falls back to it on a 503 (PT-Service-down)', async () => {
    jest.spyOn(prayerTimesApi, 'today').mockResolvedValueOnce(today);
    await expect(fetchTodayTimes()).resolves.toEqual(today);
    jest.spyOn(prayerTimesApi, 'today').mockRejectedValueOnce(new ApiError(503, 'SERVICE_UNAVAILABLE', ''));
    const fallback = await fetchTodayTimes();
    expect(fallback).toMatchObject({ fajr: '05:38', stale: true, local: { savedAt: expect.any(Number) } });
  });

  it('other errors pass through (404 not set up)', async () => {
    timesCache.set(today);
    jest.spyOn(prayerTimesApi, 'today').mockRejectedValueOnce(new ApiError(404, 'NOT_FOUND', ''));
    await expect(fetchTodayTimes()).rejects.toMatchObject({ status: 404 });
  });
});

describe('timesForDay (Worship › Salah, a past day)', () => {
  it('hand-entered times repeat every day; incomplete ones give none', () => {
    const manual = { ...config, calculationMode: 'MANUAL' as const, manualFajr: '05:12', manualZuhr: '12:40', manualAsr: '16:05', manualMaghrib: '18:20', manualIsha: '19:45' };
    expect(timesForDay('2026-12-01', manual, null)).toEqual({ fajr: '05:12', zuhr: '12:40', asr: '16:05', maghrib: '18:20', isha: '19:45' });
    expect(timesForDay('2026-12-01', { ...manual, manualIsha: null }, null)).toBeNull();
  });

  it('calculated times are worked out on the device, with the adjustments', () => {
    const t = timesForDay('2026-12-14', config, { latitude: 18.52, longitude: 73.86 })!;
    for (const v of Object.values(t)) expect(v).toMatch(/^\d{2}:\d{2}$/);
    expect(toMinutes(t.fajr)).toBeLessThan(toMinutes(t.zuhr));
    expect(toMinutes(t.maghrib)).toBeLessThan(toMinutes(t.isha));
    expect(timesForDay('2026-12-14', config, { latitude: null, longitude: null })).toBeNull();
  });
});
