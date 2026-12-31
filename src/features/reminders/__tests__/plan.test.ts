import type { PrayerTimesConfig, TodayPrayerTimes } from '@/api/prayer-times';
import type { RoutineItem, RoutineSpan } from '@/api/routine';
import type { DaySummary } from '@/api/tracking-summary';
import { displayTime, toMinutes } from '@/features/prayer-times/time';
import { timesForDay } from '@/features/today/SalahDay';
import { WORLD } from '@/ledger/world';
import { makePlan, PLAN_DAYS, timesOn, wallClock, type PlanInput, type PlanItem } from '../plan';
import { DEFAULTS, type ReminderSettings } from '../settings';
import { ALL_DONE, CHANNELS, EVENING, FEW_OPEN, GOING_QUIET, HOPE } from '../words';

jest.mock('@/services/kv-storage', () => ({ createKeyValueStorage: () => ({ getString: () => undefined, set: () => undefined, remove: () => undefined, clear: () => undefined }) }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

/** Tuesday 22 December 2026, 14:00. */
const NOW = new Date(2026, 11, 22, 14, 0);
const TODAY = '2026-12-22';
const FRIDAY = '2026-12-25';

const CONFIG = {
  id: 'c', calculationMode: 'AUTOMATIC', apiMethod: 'KARACHI', asrMethod: null, manualFajr: null, manualZuhr: null, manualAsr: null, manualMaghrib: null, manualIsha: null,
  fajrAdjustment: 0, zuhrAdjustment: 0, asrAdjustment: 0, maghribAdjustment: 0, ishaAdjustment: 0, lastFetchedAt: null,
} as PrayerTimesConfig;
const TIMES = { date: TODAY, fajr: '05:45', zuhr: '12:21', asr: '15:03', maghrib: '17:30', isha: '18:56', sunrise: '07:10', tomorrowFajr: '05:46', jumuah: null, timezone: 'Asia/Kolkata', stale: false, source: 'API' } as TodayPrayerTimes;
const manual = (fajr: string, zuhr: string, asr: string, maghrib: string, isha: string) =>
  ({ ...CONFIG, calculationMode: 'MANUAL', apiMethod: null, manualFajr: fajr, manualZuhr: zuhr, manualAsr: asr, manualMaghrib: maghrib, manualIsha: isha }) as PrayerTimesConfig;

const ALL = [0, 1, 2, 3, 4, 5, 6];
const span = (over: Partial<RoutineSpan> = {}): RoutineSpan => ({ startDate: '2026-12-01', endDate: null, unit: 'PAGES', target: 2, days: ALL, prayers: [], steps: [], ...over });
const habit = (id: string, name: string, over: Partial<RoutineItem> = {}): RoutineItem => ({ id, kind: 'QURAN', name, refId: null, part: 'ANY', sortOrder: 0, archivedAt: null, createdAt: '2026-12-01T00:00:00.000Z', spans: [span()], ...over });
const QURAN = habit('q', 'Quran');
const WALK = habit('w', 'Walk', { kind: 'CUSTOM', sortOrder: 1, spans: [span({ unit: 'TIMES', target: 1 })] });
const CALL = habit('c', 'Call home', { kind: 'CUSTOM', sortOrder: 2, spans: [span({ unit: 'TIMES', target: 1 })] });

const ON: ReminderSettings = { ...DEFAULTS, on: true, offered: true };
const plan = (over: Partial<PlanInput> = {}, settings: Partial<ReminderSettings> = {}) =>
  makePlan({ now: NOW, owner: 'me', place: { latitude: 28.61, longitude: 77.21, timezone: 'Asia/Kolkata' }, config: CONFIG, times: TIMES, routine: [], today: null, done: [], skipped: [], settings: { ...ON, ...settings }, ...over });
const of = (items: PlanItem[], id: string) => items.find((x) => x.id === id);
const clock = (item?: { at: string }) => item?.at.slice(11);
const buttons = (item?: { actions: { title: string }[] }) => item?.actions.map((a) => a.title);

describe('after each prayer', () => {
  it('asks once, a while after it begins, and about Fajr only after sunrise', () => {
    const { items } = plan();
    expect(of(items, `${TODAY}/ASR`)).toMatchObject({ at: `${TODAY}T15:48`, title: 'Asr', body: 'Have you prayed Asr?', channel: 'prayers' });
    expect(buttons(of(items, `${TODAY}/ASR`))).toEqual(['On time', 'Prayed later', 'Not yet']);
    expect(buttons(of(items, '2026-12-23/FAJR'))).toEqual(['On time', 'Made up', 'Not yet']);
    expect(buttons(of(plan({}, { details: 'prayed' }).items, `${TODAY}/ASR`))).toEqual(['Prayed', 'Not yet']);
    expect(clock(of(items, `${TODAY}/MAGHRIB`))).toBe('17:55');
    expect(clock(of(items, `${TODAY}/ISHA`))).toBe('19:41');
    const fajr = of(items, '2026-12-23/FAJR')!;
    expect(fajr.body).toBe('Did you pray Fajr this morning?');
    // Sunrise 07:10, moved by the day; never before 07:30
    expect(clock(fajr)! >= '07:38' && clock(fajr)! <= '07:43').toBe(true);
  });

  it('comes ten times in a day at most, nudges, own-time habits and Fajr’s call aside', () => {
    const { items } = plan({ routine: [QURAN, WALK] });
    for (let i = 0; i < PLAN_DAYS; i++) {
      const day = wallClock(TODAY, i * 1440).slice(0, 10);
      expect(items.filter((x) => x.at.startsWith(day) && x.away[0] === 0).length).toBeLessThanOrEqual(10);
    }
  });

  it('works the days ahead out here, moved as the server’s own times are', () => {
    // The server says Asr is 12 minutes later than this phone would work out (an adjustment)
    const usual = of(plan().items, '2026-12-30/ASR')!;
    const later = of(plan({ times: { ...TIMES, asr: '15:15' } }).items, '2026-12-30/ASR')!;
    const mins = (s: string) => Number(s.slice(11, 13)) * 60 + Number(s.slice(14));
    expect(mins(later.at) - mins(usual.at)).toBe(12);
  });

  it('uses the times typed in by hand every day, and an hour and a half for Fajr without a sunrise', () => {
    const { items } = plan({ config: manual('05:30', '13:00', '16:30', '18:00', '19:30'), times: null });
    expect(['ZUHR', 'ASR', 'MAGHRIB', 'ISHA'].map((s) => clock(of(items, `2026-12-23/${s}`)))).toEqual(['13:45', '17:15', '18:25', '20:15']);
    expect(clock(of(items, '2026-12-23/FAJR'))).toBe('07:30');
  });

  it('has one gentle second asking, while there is time to pray, and never in quiet hours', () => {
    const { items } = plan();
    const asr = of(items, `${TODAY}/ASR`)!;
    expect(asr.nudge).toMatchObject({ after: 45, latest: `${TODAY}T17:05`, gone: `${TODAY}T17:30`, body: 'There’s still time for Asr, until 5:30\u00a0PM.', channel: 'nudges' });
    expect(buttons(asr.nudge)).toEqual(['On time', 'Prayed later']);
    const isha = of(items, `${TODAY}/ISHA`)!;
    expect(isha.nudge).toMatchObject({ latest: `${TODAY}T22:29`, body: 'There’s still time for Isha tonight.' });
    expect(of(items, '2026-12-23/FAJR')!.nudge).toBeUndefined();
  });

  it('says Jumu’ah or Dhuhr on a Friday, and lets either be true', () => {
    const { items } = plan();
    const friday = of(items, `${FRIDAY}/ZUHR`)!;
    expect(friday.body).toBe('Have you prayed Jumu’ah or Dhuhr?');
    expect(buttons(friday)).toEqual(['Jumu’ah', 'Dhuhr', 'Not yet']);
    expect(friday.data).toEqual({ kind: 'prayer', date: FRIDAY, slot: 'ZUHR', friday: true });
    expect(buttons(of(items, `${TODAY}/MAGHRIB`))).toEqual(['On time', 'Prayed later', 'Not yet']);
  });

  it('leaves out the prayers switched off', () => {
    const { items } = plan({}, { prayers: { ...ON.prayers, FAJR: false, ASR: false } });
    expect(items.some((x) => /FAJR|ASR$/.test(x.id))).toBe(false);
    expect(of(items, `${TODAY}/ISHA`)).toBeDefined();
  });
});

describe('when a prayer begins', () => {
  it('says so at its start, with a button to log it, and goes when the question comes', () => {
    const { items } = plan();
    expect(of(items, `${TODAY}/ASR/begins`)).toMatchObject({ at: `${TODAY}T15:03`, gone: `${TODAY}T15:48`, title: 'Asr', body: `It’s time for Asr, until ${displayTime('17:30')}.`, channel: 'calls', about: [`${TODAY}/ASR`] });
    expect(buttons(of(items, `${TODAY}/ASR/begins`))).toEqual(['Prayed']);
    expect(of(items, `${TODAY}/ISHA/begins`)!.body).toBe('It’s time for Isha.');
    const friday = of(items, `${FRIDAY}/ZUHR/begins`)!;
    expect([friday.body, buttons(friday)]).toEqual(['It’s Friday, and Dhuhr has begun.', ['Jumu’ah', 'Dhuhr']]);
  });
  it('is on or off for each prayer, apart from the question', () => {
    const { items } = plan({}, { calls: { ...ON.calls, ASR: false }, prayers: { ...ON.prayers, MAGHRIB: false } });
    expect([of(items, `${TODAY}/ASR/begins`), of(items, `${TODAY}/MAGHRIB`)]).toEqual([undefined, undefined]);
    // With no question to take its place it stays until the prayer's time ends
    expect(of(items, `${TODAY}/MAGHRIB/begins`)!.gone).toBe(`${TODAY}T18:56`);
  });
  it('comes for Fajr only when chosen, and then in quiet hours too', () => {
    expect(of(plan().items, '2026-12-23/FAJR/begins')).toBeUndefined();
    const fajr = of(plan({}, { calls: { ...ON.calls, FAJR: true } }).items, '2026-12-23/FAJR/begins')!;
    expect(fajr.at.slice(0, 14)).toBe('2026-12-23T05:');
    expect(fajr.body).toMatch(/^It’s time for Fajr, until 7:1\d\sAM\.$/);
  });
  it('is held back by quiet hours for the others', () => {
    const { items } = plan({ config: manual('04:30', '13:00', '17:30', '21:10', '22:45'), times: null });
    expect(of(items, `${TODAY}/ISHA/begins`)).toBeUndefined();
    expect(of(items, `${TODAY}/MAGHRIB/begins`)).toBeDefined();
  });
  it('goes on for someone who has gone quiet, who is then told no goodbye', () => {
    const day = plan().items.filter((x) => x.id.startsWith('2026-12-28/'));
    expect(day.filter((x) => 12 >= x.away[0] && 12 <= x.away[1]).map((x) => x.id.split('/')[1])).toEqual(['ZUHR', 'ASR', 'MAGHRIB', 'ISHA']);
    expect(day.some((x) => x.body === GOING_QUIET)).toBe(false);
  });
});

it('shows no question once its prayer’s time has ended, ten minutes’ grace included, unless it is worded for that', () => {
  const starts = Object.fromEntries(plan().items.filter((x) => x.id.endsWith('/begins')).map((x) => [x.id, x.at]));
  const { items } = plan();
  const later = (at: string, by: number) => wallClock(at.slice(0, 10), Number(at.slice(11, 13)) * 60 + Number(at.slice(14)) + by);
  const next = { ZUHR: 'ASR', ASR: 'MAGHRIB', MAGHRIB: 'ISHA' } as Record<string, string>;
  const asked = items.filter((x) => next[x.id.split('/')[1]!] && x.channel === 'prayers');
  expect(asked.length).toBeGreaterThan(50);
  for (const x of asked) {
    const [day, slot] = x.id.split('/');
    expect([x.id, later(x.until, 10) < starts[`${day}/${next[slot!]}/begins`]!]).toEqual([x.id, true]);
  }
});

describe('late and long nights', () => {
  it('asks about Isha before quiet hours when it has begun by then', () => {
    const { items } = plan({ config: manual('04:30', '13:00', '17:30', '20:45', '22:05'), times: null });
    expect(of(items, `${TODAY}/ISHA`)).toMatchObject({ at: `${TODAY}T22:20`, body: 'Have you prayed Isha?' });
  });
  it('asks the next morning about an Isha that begins inside them, on the day it belongs to', () => {
    for (const isha of ['22:50', '00:20']) {
      const { items } = plan({ config: manual('02:40', '13:10', '17:30', '21:40', isha), times: null });
      const asked = of(items, `${TODAY}/ISHA`)!;
      expect(asked).toMatchObject({ at: '2026-12-23T07:10', body: 'Did you pray Isha last night?', data: { date: TODAY, slot: 'ISHA' } });
      expect(asked.nudge).toBeUndefined();
      expect(asked.gone > asked.until || asked.gone === asked.until).toBe(true);
    }
  });
  it('holds nothing but what someone chose themselves inside quiet hours', () => {
    const { items } = plan({ routine: [QURAN, WALK], config: manual('02:40', '13:10', '17:30', '21:40', '00:20'), times: null }, { habits: { w: { way: 'TIMES', at: ['23:15'] } }, evening: { on: true, at: '22:45' } });
    const inside = items.filter((x) => clock(x)! >= '22:30' || clock(x)! < '07:00');
    expect(new Set(inside.map((x) => x.id.split('/')[1]))).toEqual(new Set(['habit']));
  });
  it('asks nothing about a time that doesn’t exist that far north', () => {
    const { items } = plan({ now: new Date(2026, 5, 20, 14, 0), place: { latitude: 69.65, longitude: 18.96, timezone: 'Europe/Oslo' }, times: null });
    expect(items.every((x) => !/NaN|Invalid/.test(x.at + x.until + x.gone + (x.nudge?.latest ?? '')))).toBe(true);
  });
  it('keeps to the wall clock over a change of the clocks', () => {
    // London goes back an hour on 25 October 2026; the times are London's whatever this machine's zone
    const london = { now: new Date(2026, 9, 24, 14, 0), place: { latitude: 51.5, longitude: -0.12, timezone: 'Europe/London' }, times: null };
    const { items } = plan({ ...london, config: { ...CONFIG, apiMethod: 'MWL' } as PrayerTimesConfig });
    expect(clock(of(items, '2026-10-24/ZUHR'))!.slice(0, 2)).toBe('13');
    expect(clock(of(items, '2026-10-26/ZUHR'))!.slice(0, 2)).toBe('12');
  });
});

describe('the evening', () => {
  it('asks about one thing by name, with its size', () => {
    const evening = of(plan({ routine: [QURAN] }).items, `${TODAY}/evening`)!;
    expect(evening).toMatchObject({ at: `${TODAY}T21:00`, title: EVENING, body: 'Quran, 2 pages. Is it done?' });
    expect(buttons(evening)).toEqual(['Done', 'Not today']);
    expect(evening.data).toEqual({ kind: 'habits', date: TODAY, items: [{ id: 'q', kind: 'QURAN', unit: 'PAGES', target: 2, steps: [], logged: 0 }] });
  });
  it('gathers several, and has truer words ready for when some are done since', () => {
    const evening = of(plan({ routine: [QURAN, WALK, CALL] }).items, `${TODAY}/evening`)!;
    expect(evening.body).toBe('Still open today: Quran, Walk and Call home.');
    expect(buttons(evening)).toEqual(['All done', 'Open']);
    expect(evening.about).toHaveLength(3);
    expect(evening.changed).toMatchObject({ body: FEW_OPEN });
    expect(buttons(evening.changed)).toEqual(['Open']);
  });
  it('asks nothing about what is done, left for today, paused or not planned', () => {
    const today = { date: TODAY, dailyPrayers: [], routine: [{ itemId: 'w', date: TODAY, amount: 1, unit: 'TIMES', steps: [] }], quran: [], dhikr: [], otherPrayers: [], fasting: [], charity: [], islamicStudy: [], fitness: [] } as unknown as DaySummary;
    const tuesdayOff = habit('t', 'Mondays only', { spans: [span({ days: [1] })] });
    const paused = habit('p', 'Paused', { spans: [span({ endDate: '2026-12-10' })] });
    const { items } = plan({ routine: [QURAN, WALK, CALL, tuesdayOff, paused], today, skipped: [`${TODAY}/habit/c`] });
    expect(of(items, `${TODAY}/evening`)!.body).toBe('Quran, 2 pages. Is it done?');
  });
  it('says so when everything chosen is done, and only then', () => {
    const prayers = ['FAJR', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA'].map((s) => `${TODAY}/${s}`);
    const whole = of(plan({ routine: [WALK], done: [...prayers, `${TODAY}/habit/w`] }).items, `${TODAY}/evening`)!;
    expect(ALL_DONE).toContain(whole.body);
    expect(whole.actions).toEqual([]);
    const oneLeft = of(plan({ routine: [WALK], done: [...prayers.slice(1), `${TODAY}/habit/w`] }).items, `${TODAY}/evening`)!;
    expect(HOPE).toContain(oneLeft.body);
    expect(of(plan({ routine: [WALK], done: prayers, skipped: [`${TODAY}/habit/w`] }).items, `${TODAY}/evening`)!.body).not.toBe(whole.body);
  });
  it('keeps twenty minutes from every prayer’s question', () => {
    const { items } = plan({ routine: [QURAN], config: manual('05:00', '13:00', '17:00', '19:10', '20:10'), times: null });
    // Isha asks at 20:55, so 21:00 moves to 21:15
    expect(clock(of(items, `${TODAY}/evening`))).toBe('21:15');
  });
  it('asks after what is so many times a week only once the week gets too short for it; at a time of its own, on every day that is left', () => {
    const gym = { ...WALK, spans: [{ ...WALK.spans[0]!, perWeek: 3 }] };
    const evenings = (items: ReturnType<typeof plan>['items']) => items.filter((i) => i.id.endsWith('/evening') && i.id < '2026-12-28' && JSON.stringify(i).includes('Walk')).map((i) => i.id.slice(8, 10));
    // Tuesday 22 December: from Friday on, every day that is left is needed for three
    expect(evenings(plan({ routine: [gym] }).items)).toEqual(['25', '26', '27']);
    expect(plan({ routine: [gym] }, { habits: { w: { way: 'TIMES', at: ['17:00'] } } }).items.filter((i) => i.id.endsWith('/habit/w') && i.id < '2026-12-28')).toHaveLength(6);
  });
  it('leaves a habit with its own time out of the evening', () => {
    const { items } = plan({ routine: [QURAN, WALK] }, { habits: { q: { way: 'TIMES', at: ['06:15'] } } });
    expect(of(items, '2026-12-23/habit/q')).toMatchObject({ at: '2026-12-23T06:15', title: 'Quran' });
    expect(of(items, '2026-12-23/evening')!.body).toBe('Walk. Is it done?');
  });
});

describe('someone who has gone quiet', () => {
  it('hears less, then one last kind word, then nothing', () => {
    const { items } = plan({ routine: [QURAN] }, { calls: { FAJR: false, ZUHR: false, ASR: false, MAGHRIB: false, ISHA: false } });
    const day = items.filter((x) => x.id.startsWith('2026-12-28/'));
    const comes = (away: number) => day.filter((x) => away >= x.away[0] && away <= x.away[1]);
    expect(comes(1)).toHaveLength(6);
    expect(comes(5).map((x) => x.id)).toEqual(['2026-12-28/hope']);
    expect(HOPE).toContain(comes(5)[0]!.body);
    expect(comes(10).map((x) => x.body)).toEqual([GOING_QUIET]);
    expect(comes(11)).toEqual([]);
  });
});

describe('private, paused and off', () => {
  it('names nothing at all in private', () => {
    const { items } = plan({ routine: [QURAN, WALK, CALL] }, { discreet: true, habits: { q: { way: 'TIMES', at: ['18:40'] } } });
    const seen = JSON.stringify(items.map(({ title, body, actions, said, nudge, changed }) => ({ title, body, actions: actions.map((a) => a.title), said: Object.values(said ?? {}), nudge: nudge && [nudge.title, nudge.body, nudge.actions.map((a) => a.title), Object.values(nudge.said ?? {})], changed })));
    expect(seen).not.toMatch(/Fajr|Dhuhr|Asr|Maghrib|Isha|Jumu|Quran|Walk|Call|pray/i);
  });
  it('is empty when off, and begins again on the day the pause ends', () => {
    expect(plan({}, { on: false }).items).toEqual([]);
    const { items } = plan({}, { pausedUntil: '2026-12-25' });
    expect(items[0]!.id.slice(0, 10)).toBe('2026-12-25');
  });
  it('asks nothing on excused days', () => {
    const { items } = plan({ excused: (day) => day === '2026-12-24' });
    expect(items.some((x) => x.id.startsWith('2026-12-24'))).toBe(false);
    expect(items.some((x) => x.id.startsWith('2026-12-26'))).toBe(true);
  });
});

it('gives the phone things it can carry out: every id once, in range, with a known channel and at most three buttons', () => {
  const { items } = plan({ routine: [QURAN, WALK, CALL] }, { habits: { q: { way: 'TIMES', at: ['18:40'] } } });
  expect(new Set(items.map((x) => x.id)).size).toBe(items.length);
  const channels = CHANNELS.map((c) => c.id as string);
  for (const x of items) {
    expect(channels).toContain(x.channel);
    expect(x.actions.length).toBeLessThanOrEqual(3);
    expect([x.id, x.at <= x.until, x.until <= x.gone]).toEqual([x.id, true, true]);
    if (x.id.split('/')[1] !== 'habit') expect([x.id, x.until.slice(11) >= '07:00' && x.until.slice(11) < '22:30']).toEqual([x.id, true]);
    if (x.nudge) expect([x.id, x.nudge.latest <= x.until]).toEqual([x.id, true]);
  }
  expect(items.at(-1)!.id.slice(0, 10) >= '2027-01-10').toBe(true);
});

it('never blames, counts what was missed, or frightens', () => {
  const { items } = plan({ routine: [QURAN, WALK, CALL] });
  expect(JSON.stringify(items)).not.toMatch(/haven’t|haven't|missed|forg[eo]t|last chance|streak|hurry|!/i);
});

describe('the Hanafi Asr', () => {
  const HANAFI = { ...CONFIG, asrMethod: 'HANAFI', asrAdjustment: 5 } as PrayerTimesConfig;
  const place = { latitude: 18.52, longitude: 73.86, timezone: 'Asia/Kolkata' };
  /** The day's Asr as every page shows it: the same place in the code works them all out. */
  const shown = (day: string) => toMinutes(WORLD.times(place, { apiMethod: 'KARACHI', asrMethod: 'HANAFI' }, day).asr) + 5;

  it.each(['2026-12-23', '2026-12-24', '2027-03-20', '2027-06-21'])('is what the reminder goes by on %s, as on the screen and for a past day', (day) => {
    const at = timesOn(day, { place, config: HANAFI, times: null })!.asr;
    expect(Math.abs(at - shown(day))).toBeLessThan(1);
    expect(toMinutes(timesForDay(day, HANAFI, place)!.asr)).toBe(shown(day));
  });

  it('doesn’t take times worked out before the choice for a correction', () => {
    const before = { ...WORLD.times(place, { apiMethod: 'KARACHI', asrMethod: 'STANDARD' }, '2026-12-23'), date: '2026-12-23', source: 'API' } as TodayPrayerTimes;
    expect(Math.abs(timesOn('2026-12-24', { place, config: HANAFI, times: before })!.asr - shown('2026-12-24'))).toBeLessThan(1);
  });
});

it('says nothing of a fast on Eid, also with a time of its own and so many times a week', () => {
  // Eid al-Fitr is Tuesday 9 March 2027 in the calendar, and the day after goes with it
  const now = new Date(2027, 2, 5, 14, 0);
  for (const over of [{}, { perWeek: 6 }, { every: { days: 2, from: '2027-03-05' } }] as Partial<RoutineSpan>[]) {
    const fast = habit('f', 'Fast', { kind: 'FASTING', spans: [span({ unit: 'TIMES', target: 1, ...over })] });
    const { items } = plan({ now, routine: [fast] }, { habits: { f: { way: 'TIMES', at: ['20:00'] } } });
    const days = items.filter((x) => JSON.stringify([x.title, x.body, x.about]).includes('Fast') || x.about.some((a) => a.endsWith('/habit/f'))).map((x) => x.at.slice(0, 10));
    expect(days).toContain('2027-03-11');
    expect(days.filter((d) => d === '2027-03-09' || d === '2027-03-10')).toEqual([]);
  }
});
