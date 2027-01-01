import type { PrayerTimesConfig, TodayPrayerTimes } from '@/api/prayer-times';
import type { RoutineItem, RoutineSpan } from '@/api/routine';
import { makePlan, type PlanInput, type PlanItem, type Step } from '../plan';
import { DEFAULTS, type ReminderSettings } from '../settings';
import { CHANNELS } from '../words';
import { atLevel, fewer, LEVEL_IDS, levelOf, rankOf, type LevelId } from '../levels';

jest.mock('@/services/kv-storage', () => ({ createKeyValueStorage: () => ({ getString: () => undefined, set: () => undefined, remove: () => undefined, clear: () => undefined }) }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

/** Tuesday 22 December 2026, 14:00. */
const NOW = new Date(2026, 11, 22, 14, 0);
const TODAY = '2026-12-22';
const DAY = '2026-12-23';

const CONFIG = {
  id: 'c', calculationMode: 'AUTOMATIC', apiMethod: 'KARACHI', asrMethod: null, manualFajr: null, manualZuhr: null, manualAsr: null, manualMaghrib: null, manualIsha: null,
  fajrAdjustment: 0, zuhrAdjustment: 0, asrAdjustment: 0, maghribAdjustment: 0, ishaAdjustment: 0, lastFetchedAt: null,
} as PrayerTimesConfig;
const TIMES = { date: TODAY, fajr: '05:45', zuhr: '12:21', asr: '15:03', maghrib: '17:30', isha: '18:56', sunrise: '07:10', tomorrowFajr: '05:46', jumuah: null, timezone: 'Asia/Kolkata', stale: false, source: 'API' } as TodayPrayerTimes;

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
const buttons = (item?: { actions: { title: string }[] }) => item?.actions.map((a) => a.title);


const HOME = { id: 'h', name: 'Home', isDefault: true };
const MASJID = { id: 'm', name: 'Masjid', isDefault: true };
const ROUTINE = [QURAN, { ...WALK, part: 'MORNING' as const }, CALL];
const at = (level: LevelId, over: Partial<PlanInput> = {}, settings: Partial<ReminderSettings> = {}) => plan({ routine: ROUTINE, places: [HOME, MASJID], ...over }, { ...atLevel(level, ON), ...settings });
/** What comes on a day to someone who last answered `away` days before it. */
const comes = (items: PlanItem[], day = DAY, away = 0) => items.filter((x) => x.at.startsWith(day) && away >= x.away[0] && away <= x.away[1]).sort((a, b) => a.at.localeCompare(b.at));

describe('the five levels', () => {
  it('bring the number they promise', () => {
    expect(LEVEL_IDS.map((level) => comes(at(level).items).length)).toEqual([2, 6, 10, 17, 29]);
  });
  it('are read back from the switches, and keep what is the person’s own', () => {
    for (const level of LEVEL_IDS) expect(levelOf({ ...ON, ...atLevel(level, ON) })).toBe(level);
    expect(levelOf(DEFAULTS)).toBe('steady');
    const mine: ReminderSettings = { ...ON, calls: { ...ON.calls, FAJR: true }, habits: { q: { way: 'TIMES', at: ['06:15'] } }, details: 'prayed', evening: { on: true, at: '20:00' } };
    const close = { ...mine, ...atLevel('close', mine) };
    expect(levelOf(close)).toBe('close');
    expect(close).toMatchObject({ habits: { q: { way: 'TIMES', at: ['06:15'] } }, details: 'prayed', evening: { at: '20:00' }, calls: { FAJR: true } });
    expect(levelOf({ ...close, ending: true })).toBeNull();
  });
  it('go down one at a time with "Fewer", and stop at the fewest', () => {
    let settings: ReminderSettings = { ...ON, ...atLevel('always', ON) };
    const down = LEVEL_IDS.map(() => levelOf((settings = { ...settings, ...fewer(settings) })));
    expect(down).toEqual(['close', 'steady', 'few', 'one', 'one']);
    const own = { ...ON, ...atLevel('close', ON), again: 'quarter' as const };
    expect([levelOf(own), rankOf(own), levelOf({ ...own, ...fewer(own) })]).toEqual([null, 2, 'close']);
  });
  it('hold nothing in quiet hours, keep what is asked to three buttons, and never repeat an id', () => {
    for (const level of LEVEL_IDS) {
      const { items } = at(level, {}, { again: level === 'always' ? 'quarter' : atLevel(level, ON).again });
      expect(new Set(items.map((x) => x.id)).size).toBe(items.length);
      const channels = CHANNELS.map((c) => c.id as string);
      const steps = (x: { then?: { items: Step[] } }): Step[] => (x.then?.items ?? []).flatMap((s) => [s, ...steps(s)]);
      for (const x of items) {
        expect(channels).toContain(x.channel);
        expect([x.id, x.at.slice(11) >= '07:00' && x.at.slice(11) < '22:30']).toEqual([x.id, true]);
        expect([x.id, x.at <= x.until, x.until <= x.gone]).toEqual([x.id, true, true]);
        for (const asked of [x, ...steps(x), ...(x.nudge ? [x.nudge, ...steps(x.nudge)] : [])]) expect([x.id, asked.actions.length <= 3]).toEqual([x.id, true]);
      }
    }
  });
  it('never blame, count what was missed, or frighten', () => {
    for (const level of LEVEL_IDS) expect(JSON.stringify(at(level).items)).not.toMatch(/haven’t|haven't|missed|forg[eo]t|last chance|streak|hurry|!/i);
  });
  it('name nothing in private, at the most either', () => {
    const { items, talk } = at('always', {}, { discreet: true });
    const seen = JSON.stringify(items.map(({ title, body, actions, said, nudge, changed, then }) => [title, body, actions.map((a) => a.title), said && Object.values(said), nudge && [nudge.title, nudge.body, nudge.actions.map((a) => a.title)], changed, then]));
    expect(seen).not.toMatch(/Fajr|Dhuhr|Asr|Maghrib|Isha|Jumu|Quran|Walk|Call|pray|Home|Masjid/i);
    expect(talk).toBeUndefined();
  });
});

describe('always with you', () => {
  const { items, talk } = at('always');
  it('goes with a prayer from ten minutes before it until a little before it ends, in one line of the list', () => {
    const asr = items.filter((x) => x.tag === `${DAY}/ASR`).sort((a, b) => a.at.localeCompare(b.at));
    expect(asr.map((x) => `${x.at.slice(11)} ${x.body}`.replace(/\s/g, ' '))).toEqual([
      '14:53 Asr begins at 3:03 PM. A good time for wudu.',
      '15:03 It’s time for Asr, until 5:31 PM.',
      '15:48 Have you prayed Asr?',
      '16:33 Asr can be prayed until 5:31 PM. Have you prayed?',
      '17:06 There’s still time for Asr, until 5:31 PM.',
    ]);
    // It asks again by itself, so "Not yet" needs nothing of its own
    expect(asr.every((x) => !x.nudge && x.about[0] === `${DAY}/ASR`)).toBe(true);
  });
  it('asks as often as chosen, only while there is time to pray', () => {
    const asked = (again: ReminderSettings['again']) => at('always', {}, { again }).items.filter((x) => x.id.startsWith(`${DAY}/ZUHR/again`)).map((x) => x.at.slice(11));
    expect(asked('off')).toEqual([]);
    expect(asked('half')).toEqual(['13:36', '14:06', '14:36']);
    expect(asked('quarter')).toHaveLength(6);
  });
  it('says good night with tomorrow’s Fajr, and a way to fewer', () => {
    const night = of(items, `${DAY}/night`)!;
    expect(night.body).toMatch(/^Tomorrow begins with Fajr at 5:4\d\sAM\.$/);
    expect(night.actions.map((a) => a.id)).toEqual(['keep', 'fewer']);
  });
  it('has what could come next ready for after an answer', () => {
    expect(talk!.filter((t) => t.day === DAY).map((t) => t.body)).toEqual(['Next, if you like: Quran, 2 pages.', 'Next, if you like: Call home.']);
  });
  it('has the day’s questions gone by the evening, which gathers what is left', () => {
    const now = items.filter((x) => x.id.startsWith(`${DAY}/habit/`));
    expect(now.length).toBeGreaterThan(4);
    expect(now.every((x) => x.gone === `${DAY}T21:00` && x.until <= x.gone)).toBe(true);
  });
  it('gives up its second asking to "In an hour"', () => {
    const again = `${DAY}/habit/w/now/again`;
    expect(of(items, again)).toBeDefined();
    expect(of(at('always', { skipped: [again] }).items, again)).toBeUndefined();
  });
  it('offers no moment "now" for a fast or a night’s sleep, and five things at most', () => {
    const fast = habit('f', 'Fast', { kind: 'FASTING', spans: [span({ unit: 'TIMES', target: 1 })] });
    const many = Array.from({ length: 9 }, (_, i) => habit(`h${i}`, `Habit ${i}`, { kind: 'CUSTOM', sortOrder: i }));
    const day = at('close', { routine: [fast, ...many] }).items.filter((x) => x.id.startsWith(DAY) && x.id.endsWith('/now'));
    expect(day).toHaveLength(5);
    expect(day.some((x) => x.id.includes('/f/'))).toBe(false);
  });
});

describe('someone who stops answering goes down one level at a time', () => {
  const { items } = at('always');
  const on = (away: number) => comes(items, '2026-12-27', away);
  it('from all of it, to the routine, to the prayers, to a kind word, and the prayers go on being called', () => {
    expect([0, 2, 3, 5, 6, 8, 9, 15, 18].map((away) => on(away).length)).toEqual([29, 29, 17, 18, 10, 10, 5, 5, 4]);
    expect(on(18).every((x) => x.channel === 'calls')).toBe(true);
  });
  it('and is asked once each time whether it is still the right number', () => {
    const asked = (away: number) => on(away).filter((x) => x.data.kind === 'level').map((x) => x.actions.map((a) => a.id));
    expect([1, 2, 3, 5, 6].map((away) => asked(away).length)).toEqual([1, 1, 0, 1, 0]);
    expect(on(2).find((x) => x.data.kind === 'level')!.body).toBe('Is this still the right number of reminders?');
  });
});

describe('one question for the whole day', () => {
  it('asks about all five, then one by one in the same place, then the routine', () => {
    const whole = of(at('one').items, `${DAY}/whole`)!;
    expect(whole).toMatchObject({ body: 'Did you pray all five today?', data: { kind: 'prayers', slots: ['FAJR', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA'] } });
    expect(buttons(whole)).toEqual(['All five', 'One by one', 'Ask later']);
    expect(whole.then!.on).toEqual(['all', 'one']);
    expect(whole.then!.items.map((s) => s.title)).toEqual(['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha', 'Your evening']);
    expect(whole.nudge!.then).toEqual(whole.then);
  });
  it('leaves out an Isha that has only just begun, and knows what is logged', () => {
    const late = { ...CONFIG, calculationMode: 'MANUAL', apiMethod: null, manualFajr: '03:30', manualZuhr: '13:10', manualAsr: '17:20', manualMaghrib: '20:15', manualIsha: '21:50' } as PrayerTimesConfig;
    const summer = of(at('one', { config: late, times: null }).items, `${DAY}/whole`)!;
    expect(summer.body).toBe('Did you pray each of today’s prayers so far?');
    const some = of(at('one', { done: [`${TODAY}/ZUHR`] }).items, `${TODAY}/whole`)!;
    expect([some.body, buttons(some)![0]]).toEqual(['Some of today is logged. Did you pray the rest?', 'The rest too']);
    const all = ['FAJR', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA'].map((s) => `${TODAY}/${s}`);
    expect(of(at('one', { done: all }).items, `${TODAY}/evening`)!.body).toMatch(/^Still open today/);
  });
});

describe('where it was prayed', () => {
  it('follows the first answer, with the places used most', () => {
    const asr = of(at('steady').items, `${DAY}/ASR`)!;
    expect(asr.then).toMatchObject({ on: ['prayed', 'later', 'madeup', 'jumuah', 'dhuhr'], items: [{ body: 'Where did you pray?', actions: [{ id: 'at:h', title: 'Home' }, { id: 'at:m', title: 'Masjid' }], said: { 'at:h': 'Asr logged, at home', 'at:m': 'Asr logged, at the masjid' } }] });
  });
  it('isn’t asked without places, or by someone who wants only whether or when', () => {
    expect(of(at('steady', { places: [] }).items, `${DAY}/ASR`)!.then).toBeUndefined();
    expect(of(at('steady', {}, { details: 'when' }).items, `${DAY}/ASR`)!.then).toBeUndefined();
  });
});
