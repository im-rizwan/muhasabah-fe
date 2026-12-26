import { hijriFor } from '@/features/shared/hijri';
import { addDays, addMonths, daysFrom, eachDay, isDay, longDay, monthEnd, rangeLength, rangeWords, weekPlace, weekStart, weekday } from '../dates';
import {
  canGoEarlier,
  canGoLater,
  clampCustom,
  customRangeError,
  earliestPickable,
  END_BEFORE_START,
  latestRamadan,
  presetOptions,
  presetRange,
  rangeBefore,
  resolveRange,
  TOO_LONG,
} from '../ranges';

describe('calendar days', () => {
  it('adds days across month and year ends and the leap day', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
    expect(daysFrom('2028-02-01', '2028-03-01')).toBe(29);
    expect(rangeLength('2024-01-01', '2024-12-31')).toBe(366);
  });

  it('never shifts across a daylight-saving change, whatever the device zone', () => {
    // 29 March 2026 is the EU change, 8 March the US one: still one day each
    expect(eachDay('2026-03-28', '2026-03-30')).toEqual(['2026-03-28', '2026-03-29', '2026-03-30']);
    expect(eachDay('2026-03-07', '2026-03-09')).toHaveLength(3);
    expect(eachDay('2026-03-02', '2026-03-01')).toEqual([]);
  });

  it('clamps months to their last day', () => {
    expect(addMonths('2026-03-31', -1)).toBe('2026-02-28');
    expect(addMonths('2028-03-31', -1)).toBe('2028-02-29');
    expect(addMonths('2026-12-14', -3)).toBe('2026-09-14');
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(monthEnd('2028-02-10')).toBe('2028-02-29');
  });

  it('starts weeks on Monday, as the day pickers do', () => {
    expect(weekday('2026-12-06')).toBe(0);
    expect(weekPlace('2026-12-07')).toBe(0);
    expect(weekPlace('2026-12-06')).toBe(6);
    expect(weekStart('2026-12-13')).toBe('2026-12-07');
    expect(weekStart('2026-12-14')).toBe('2026-12-14');
    expect(weekStart('2027-01-01')).toBe('2026-12-28');
  });

  it('knows a real day', () => {
    expect(isDay('2028-02-29')).toBe(true);
    expect(isDay('2026-02-29')).toBe(false);
    expect(isDay('2026-13-01')).toBe(false);
    expect(isDay('tomorrow')).toBe(false);
    expect(isDay(undefined)).toBe(false);
  });

  it('writes ranges as the designs do', () => {
    const today = '2026-12-14';
    expect(rangeWords('2026-12-06', '2026-12-12', today)).toBe('6 to 12 December');
    expect(rangeWords('2026-11-29', '2026-12-05', today)).toBe('29 November to 5 December');
    expect(rangeWords('2026-09-15', '2026-12-14', today)).toBe('15 September to 14 December');
    expect(rangeWords('2025-12-28', '2026-01-03', today)).toBe('28 December 2025 to 3 January 2026');
    expect(rangeWords('2026-02-18', '2026-03-19', today, true)).toBe('18 Feb to 19 Mar');
    expect(rangeWords('2026-12-01', '2026-12-05', today, true)).toBe('1 to 5 Dec');
    expect(longDay('2026-12-10', today)).toBe('Thursday 10 December');
    expect(longDay('2025-12-10', today)).toBe('Wednesday 10 December 2025');
  });
});

describe('ranges', () => {
  const today = '2026-12-14';

  it('a week runs Monday to Sunday, opens on this one and steps back', () => {
    const week = resolveRange({ period: 'week', offset: 0, custom: null }, today);
    expect(week).toMatchObject({ start: '2026-12-14', end: '2026-12-20', through: '2026-12-14', heading: '14 to 20 December' });
    const before = resolveRange({ period: 'week', offset: -1, custom: null }, today);
    expect(before).toMatchObject({ start: '2026-12-07', end: '2026-12-13', through: '2026-12-13', heading: '7 to 13 December' });
    // A week across the year's end
    expect(resolveRange({ period: 'week', offset: 0, custom: null }, '2027-01-01').heading).toBe('28 December 2026 to 3 January 2027');
  });

  it('a month opens on this month, read up to today', () => {
    const month = resolveRange({ period: 'month', offset: 0, custom: null }, today);
    expect(month).toMatchObject({ start: '2026-12-01', end: '2026-12-31', through: today, heading: 'December 2026', title: 'December 2026' });
    expect(resolveRange({ period: 'month', offset: -10, custom: null }, today)).toMatchObject({ start: '2026-02-01', end: '2026-02-28', through: '2026-02-28' });
    expect(resolveRange({ period: 'month', offset: -12, custom: null }, '2029-03-31')).toMatchObject({ start: '2028-03-01' });
    expect(resolveRange({ period: 'month', offset: -1, custom: null }, '2028-03-31')).toMatchObject({ start: '2028-02-01', end: '2028-02-29' });
  });

  it('a year is the whole year, read up to today, and the ones before it', () => {
    expect(resolveRange({ period: 'year', offset: 0, custom: null }, today)).toMatchObject({ start: '2026-01-01', end: '2026-12-31', through: today, heading: '2026' });
    expect(resolveRange({ period: 'year', offset: -2, custom: null }, today)).toMatchObject({ start: '2024-01-01', end: '2024-12-31', through: '2024-12-31', heading: '2024' });
  });

  it('is set beside the range just before it, of the same kind and length', () => {
    const before = (choice: Parameters<typeof resolveRange>[0]) => rangeBefore(choice, resolveRange(choice, today), today);
    expect(before({ period: 'week', offset: 0, custom: null })).toMatchObject({ start: '2026-12-07', through: '2026-12-13' });
    expect(before({ period: 'month', offset: -2, custom: null })).toMatchObject({ start: '2026-09-01', through: '2026-09-30' });
    expect(before({ period: 'year', offset: 0, custom: null })).toMatchObject({ start: '2025-01-01', through: '2025-12-31' });
    expect(before({ period: 'custom', offset: 0, custom: { preset: 'pick', start: '2026-12-01', end: '2026-12-10' } })).toMatchObject({ start: '2026-11-21', end: '2026-11-30' });
  });

  it('Later is off on the current period; Earlier is off before the account began, or a year back', () => {
    const month = resolveRange({ period: 'month', offset: 0, custom: null }, today);
    expect(canGoLater({ period: 'month', offset: 0, custom: null })).toBe(false);
    expect(canGoLater({ period: 'month', offset: -1, custom: null })).toBe(true);
    expect(canGoEarlier(month, '2026-12-03', '2026-12-14')).toBe(false);
    expect(canGoEarlier(month, '2026-12-01', '2026-12-14')).toBe(false);
    expect(canGoEarlier(month, '2026-11-30', '2026-12-14')).toBe(true);
    expect(canGoEarlier(month, null, '2026-12-14')).toBe(true);
    // With no first day known, Earlier stops at the earliest day a log can have (a year back)
    const yearBack = resolveRange({ period: 'month', offset: -12, custom: null }, '2026-12-14');
    expect(yearBack.start).toBe('2025-12-01');
    expect(canGoEarlier(yearBack, null, '2026-12-14')).toBe(false);
    expect(canGoEarlier(resolveRange({ period: 'month', offset: -11, custom: null }, '2026-12-14'), null, '2026-12-14')).toBe(true);
  });

  it('custom ranges: presets, and dates of the person’s own', () => {
    expect(presetRange('d30', today)).toEqual({ preset: 'd30', start: '2026-11-15', end: today });
    expect(presetRange('m3', today)).toEqual({ preset: 'm3', start: '2026-09-15', end: today });
    const picked = resolveRange({ period: 'custom', offset: 0, custom: { preset: 'pick', start: '2026-09-01', end: '2026-12-14' } }, today);
    expect(picked).toMatchObject({ overline: 'Custom', title: '1 September to 14 December' });
  });

  it('finds the latest Ramadan from the app’s Hijri dates', () => {
    const r = latestRamadan(today);
    expect(r).not.toBeNull();
    // Ramadan 1447 began on 18 or 19 February 2026 (Umm al-Qura or the tabular calendar)
    expect(r!.year).toBe(1447);
    expect(['2026-02-17', '2026-02-18', '2026-02-19']).toContain(r!.start);
    expect(daysFrom(r!.start, r!.end) + 1).toBeGreaterThanOrEqual(29);
    const option = presetOptions(today).find((o) => o.value === 'ramadan');
    expect(option?.label).toBe('Ramadan 1447');
    expect(option?.meta).toMatch(/^1\d Feb to 1\d Mar$/);
    // In Ramadan itself, it runs to today
    const during = latestRamadan('2026-03-01');
    expect(during?.end).toBe('2026-03-01');
  });

  it('refuses an end before the start or more than a year, and keeps picked dates readable', () => {
    expect(customRangeError('2026-09-01', '2026-08-31')).toBe(END_BEFORE_START);
    expect(customRangeError('2026-09-01', '2026-09-01')).toBeNull();
    expect(customRangeError('2025-12-14', '2026-12-14')).toBeNull();
    expect(customRangeError('2025-12-13', '2026-12-14')).toBe(TOO_LONG);
    expect(earliestPickable(today)).toBe('2025-12-14');
    expect(clampCustom({ preset: 'pick', start: '2024-01-01', end: '2027-01-01' }, today)).toEqual({ preset: 'pick', start: '2025-12-14', end: today });
  });
});

it('finds the same Ramadan as a look at every single day, without looking at every day', () => {
  const slow = (today: string) => {
    let end = today;
    while (hijriFor(end).month !== 9) end = addDays(end, -1);
    let start = end;
    while (hijriFor(addDays(start, -1)).month === 9) start = addDays(start, -1);
    return { year: hijriFor(end).year, start, end };
  };
  for (let i = 0; i < 1200; i += 7) {
    const day = addDays('2025-01-01', i);
    expect(latestRamadan(day)).toEqual(slow(day));
  }
});
