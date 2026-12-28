import type { PhoneApp, UseDay } from '../../../../modules/pause';
import { shiftDay } from '@/features/shared/dates';
import { calm, calmWords, eveningWords } from '../evening';
import { insteadOn } from '../instead';
import { nights } from '../night';
import { NOTHING_KNOWN, planFrom } from '../plan';
import { inSeason, isOver, isToCome, seasonOf } from '../season';
import { DEFAULTS } from '../settings';

jest.mock('@/services/kv-storage', () => ({ createKeyValueStorage: () => jest.requireActual('@/services/kv-storage').memoryStorage() }));

const DAY = '2026-12-27';
const pune = { place: { latitude: 18.52, longitude: 73.86, timezone: 'Asia/Kolkata' }, config: { calculationMode: 'AUTOMATIC', apiMethod: 'KARACHI', asrMethod: 'HANAFI' }, times: null } as Parameters<typeof nights>[1];

describe('only at night', () => {
  it('is from Isha to the next Fajr, last night’s too', () => {
    const all = nights(DAY, pune);
    expect(all).toHaveLength(22);
    expect(all[0]!.from.slice(0, 10)).toBe('2026-12-26');
    for (const { from, until } of all) {
      expect(until.slice(0, 10)).toBe(shiftDay(from.slice(0, 10), 1));
      expect(from.slice(11) > '19:00' && until.slice(11) < '06:30').toBe(true);
    }
  });
  it('goes by the clock where the times aren’t known', () => {
    expect(planFrom({ ...DEFAULTS, night: true }).hours).toEqual({ spans: [], otherwise: { from: '22:00', until: '06:00' } });
  });
});

describe('a season', () => {
  const ramadan = seasonOf('RAMADAN', DAY);
  it('is the next Ramadan, or its last ten nights from the day before the first of them', () => {
    expect(ramadan.from > DAY && ramadan.until >= shiftDay(ramadan.from, 28) && ramadan.until <= shiftDay(ramadan.from, 29)).toBe(true);
    const ten = seasonOf('LAST_TEN', DAY);
    expect([ten.from, ten.until]).toEqual([shiftDay(ramadan.from, 19), ramadan.until]);
    // Chosen in their middle they're this year's
    expect(seasonOf('LAST_TEN', shiftDay(ten.from, 4))).toEqual(ten);
  });
  it('holds on its days and on no others', () => {
    const s = { season: ramadan };
    expect([isToCome(s, DAY), inSeason(s, DAY), inSeason(s, ramadan.from), inSeason(s, ramadan.until), isOver(s, shiftDay(ramadan.until, 1))]).toEqual([true, false, true, true, true]);
    expect(inSeason({ season: null }, DAY)).toBe(true);
    expect(planFrom({ ...DEFAULTS, season: ramadan }).season).toEqual({ from: ramadan.from, until: ramadan.until, begins: 'Your pause before apps begins today, for Ramadan' });
  });
});

it('offers what is still open in their own day, and nothing of it to someone who didn’t ask', () => {
  const span = { startDate: '2026-01-01', endDate: null, unit: 'MINUTES', target: 20, days: [0, 1, 2, 3, 4, 5, 6], perWeek: null };
  const items = [
    { id: 'walk', kind: 'OWN', name: 'Walk', refId: null, part: 'ANY', sortOrder: 0, archivedAt: null, createdAt: '2026-01-01T00:00:00Z', spans: [span] },
    { id: 'five', kind: 'PRAYERS', name: 'The five prayers', refId: null, part: 'ANY', sortOrder: 1, archivedAt: null, createdAt: '2026-01-01T00:00:00Z', spans: [{ ...span, unit: 'TIMES', target: 5 }] },
  ] as unknown as Parameters<typeof insteadOn>[0];
  const days = insteadOn(items, DAY, undefined);
  expect(days).toEqual({ [DAY]: ['Walk, 20 minutes'], '2026-12-28': ['Walk, 20 minutes'], '2026-12-29': ['Walk, 20 minutes'], '2026-12-30': ['Walk, 20 minutes'] });
  const known = { ...NOTHING_KNOWN, instead: days };
  expect(planFrom(DEFAULTS, known).instead).toBeNull();
  expect(planFrom({ ...DEFAULTS, instead: true }, known).instead).toEqual({ days, words: 'Or: {thing}', page: 'muhasabah:///today' });
});

const IG: PhoneApp = { id: 'ig', name: 'Instagram', kind: 'social', canPause: true };
const MAPS: PhoneApp = { id: 'maps', name: 'Maps', kind: '', canPause: true };
const week = (usual: number, today: number, known = 6): UseDay[] => [...Array.from({ length: known }, (_, i) => ({ day: shiftDay(DAY, i - known), apps: { ig: usual, maps: 300 } })), { day: DAY, apps: { ig: today, maps: 90 } }];

it('says in the evening how the day was, and never that it was too much', () => {
  const say = (usual: number, today: number, known?: number) => eveningWords(week(usual, today, known), [IG, MAPS], { ig: 'Instagram' });
  expect(say(120, 80)).toBe('1 h 20 min on Instagram today, 40 min less than usual.');
  expect(say(40, 80)).toBe('1 h 20 min on Instagram today. On a usual day it’s 40 min.');
  expect(say(80, 80)).toBe('1 h 20 min on Instagram today, about as usual.');
  expect(say(120, 80, 2)).toBe('1 h 20 min on Instagram today.');
  expect(say(120, 0)).toBeNull();
});

it('asks whether it is still needed after three calm weeks, and then not for eight', () => {
  const set = { on: true, began: { day: '2026-12-01', average: 100 }, kept: null, apps: { ig: 'Instagram' } };
  expect(calm(set, 12, '2026-12-21')).toBeNull();
  expect(calm(set, 12, '2026-12-22')).toEqual({ then: 100, now: 12 });
  expect(calm(set, 60, DAY)).toEqual({ then: 100, now: 60 });
  expect(calm(set, 61, DAY)).toBeNull();
  expect(calm({ ...set, kept: DAY }, 12, shiftDay(DAY, 55))).toBeNull();
  expect(calm({ ...set, kept: DAY }, 12, shiftDay(DAY, 56))).not.toBeNull();
  expect(calm({ ...set, on: false }, 12, DAY)).toBeNull();
  expect(calmWords({ then: 100, now: 12 })).toBe('The apps you chose are open 12 min on a usual day, and it was 1 h 40 min when you began. You can keep the pause, or do without it.');
});
