import type { FitnessLog, SkillProgressLog, SkillTopic, SleepLog, StudyLog } from '@/api/growth';
import { formatDuration, formatTotal, groupByDay, editTitle, pickerItems } from '../shared/format';
import { studyLoggedToast, studyStats, studySubtitle } from '../study/logic';
import { entriesOf, entrySubtitle, levelOf, shownTopicsOf, saidLine, skillSubtitle, topicsLine } from '../study/skills';
import {
  amountText,
  foodAmount,
  bedDayFor,
  clock,
  fitrahSaveLabel,
  fromIso,
  healthGroups,
  minutesBetween,
  minutesMovedThisMonth,
  nightName,
  rowText,
  sleepError,
  sleepLoggedToast,
  sleepWord,
  toIso,
} from '../health/logic';
import { checkNewSkill, NAME_TAKEN } from '../study/ui/AddSkillSheet';
import { newStudyDraft } from '../study/ui/StudySection';
import { newSleepDraft } from '../health/ui/HealthSection';
import { cleanName } from '../shared/mutations';
import { NAME_HELPER } from '../shared/AddItemSheet';

jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));

const now = new Date(2026, 11, 14, 10, 0); // Monday 14 December 2026
const at = (day: string) => `${day}T00:00:00.000Z`;

describe('durations', () => {
  it('reads minutes as hours and minutes', () => {
    expect(formatDuration(45)).toBe('45 min');
    expect(formatDuration(60)).toBe('1 hr');
    expect(formatDuration(90)).toBe('1 hr 30 min');
    expect(formatDuration(370)).toBe('6 hr 10 min');
  });
  it('rounds a stat card total to the hour once past an hour', () => {
    expect(formatTotal(40)).toBe('40 min');
    expect(formatTotal(660)).toBe('11 hr');
    expect(formatTotal(689)).toBe('11 hr');
  });
});

describe('day groups', () => {
  it('groups newest day first with Today and long days', () => {
    const g = groupByDay([{ d: '2026-12-12' }, { d: '2026-12-14' }, { d: '2026-12-12' }], (r) => r.d, now);
    expect(g.map((x) => x.title)).toEqual(['Today', 'Saturday 12 December']);
    expect(g[1]!.items).toHaveLength(2);
  });
  it('titles an edit sheet with the day', () => {
    expect(editTitle('Tafsir', '2026-12-14', now)).toBe('Tafsir, today');
    expect(editTitle('Walking', '2026-12-12', now)).toBe('Walking, Saturday 12 December');
  });
  it('keeps an archived item chosen on a log being edited', () => {
    const list = [
      { id: 'a', name: 'A', isDefault: true },
      { id: 'b', name: 'B', isDefault: false, archivedAt: '2026-12-01' },
    ];
    expect(pickerItems(list).map((x) => x.id)).toEqual(['a']);
    expect(pickerItems(list, { id: 'b', name: 'B' }).map((x) => x.id)).toEqual(['a', 'b']);
  });
  it('cleans names', () => {
    expect(cleanName('  Black   seed ')).toBe('Black seed');
  });
});

describe('study', () => {
  const log = (id: string, day: string, mins: number, subjectId = 's1'): StudyLog => ({
    id,
    subjectId,
    studyModeId: 'm1',
    durationMins: mins,
    date: at(day),
  });
  it('adds up this month and counts subjects this year', () => {
    const logs = [log('a', '2026-12-14', 45), log('b', '2026-12-01', 30, 's2'), log('c', '2026-11-30', 60, 's3'), log('d', '2025-12-30', 60, 's4')];
    expect(studyStats(logs, now)).toEqual({ monthMins: 75, subjectsThisYear: 3 });
  });
  it('words rows and toasts', () => {
    expect(studySubtitle('With a teacher', 45)).toBe('With a teacher · 45 min');
    expect(studyLoggedToast(45, 'Tafsir')).toBe('45 min of Tafsir logged');
  });
  it('starts a new log from the newest one', () => {
    const subjects = [
      { id: 's1', name: 'Tafsir', isDefault: true },
      { id: 's2', name: 'Hadith', isDefault: true },
    ];
    const modes = [{ id: 'm1', name: 'Book', isDefault: true }];
    expect(newStudyDraft('2026-12-14', [log('a', '2026-12-13', 45, 's2')], subjects, modes)).toMatchObject({ subjectId: 's2', studyModeId: 'm1', durationMins: 45 });
    expect(newStudyDraft('2026-12-14', [], subjects, modes)).toMatchObject({ subjectId: 's1', durationMins: 30 });
  });
});

describe('skills', () => {
  const topics: SkillTopic[] = [
    { id: 't1', skillId: 'k', name: 'Nahw', isPending: false },
    { id: 't2', skillId: 'k', name: 'Reading', isPending: true },
    { id: 't3', skillId: 'k', name: 'Sarf', isPending: false },
    { id: 't4', skillId: 'k', name: 'Old', isPending: false, archivedAt: '2026-12-01' },
  ];
  const entry = (id: string, day: string, progress: number, topicId: string | null = null): SkillProgressLog => ({
    id,
    skillId: 'k',
    skillTopicId: topicId,
    progress,
    date: at(day),
  });
  it('shows progress as five words, never a number', () => {
    expect([0, 25, 50, 75, 100].map((p) => levelOf(p).label)).toEqual(['Just starting', 'Finding my feet', 'Comfortable', 'Confident', 'Could teach it']);
    expect(levelOf(60).label).toBe('Comfortable');
    expect(levelOf(5).label).toBe('Just starting');
  });
  it('counts covered topics and words the list row', () => {
    expect(topicsLine(topics)).toBe('2 of 3 topics covered');
    expect(topicsLine([])).toBeNull();
    expect(skillSubtitle(entry('e', '2026-12-12', 50), topics)).toBe('Comfortable · 2 of 3 topics covered');
    expect(skillSubtitle(entry('e', '2026-12-12', 25), [])).toBe('Finding my feet');
  });
  it('lists topics in the server’s order, covered or not, without archived ones', () => {
    expect(shownTopicsOf(topics).map((t) => t.id)).toEqual(['t1', 't2', 't3']);
  });
  it('orders entries newest first and words them', () => {
    const list = entriesOf([entry('a', '2026-10-01', 0), entry('b', '2026-12-12', 50, 't1'), { ...entry('c', '2026-12-13', 75), skillId: 'other' }], 'k');
    expect(list.map((e) => e.id)).toEqual(['b', 'a']);
    expect(entrySubtitle(list[0]!, topics)).toBe('Nahw');
    expect(entrySubtitle(list[1]!, topics)).toBeUndefined();
  });
  it('says what they said last', () => {
    expect(saidLine(50, '2026-12-12', now)).toBe('You said it’s going comfortably, on Saturday 12 December.');
    expect(saidLine(0, '2026-12-14', now)).toBe('You said you’re just starting, today.');
  });
  it('checks a new skill: a name taken, an archived one, topics', () => {
    const skills = [
      { id: 'a', name: 'Arabic language' },
      { id: 'b', name: 'Calligraphy', archivedAt: '2026-12-01' },
    ];
    expect(checkNewSkill('arabic Language', [''], skills)).toMatchObject({ ok: false, nameError: NAME_TAKEN });
    expect(checkNewSkill('x', [''], skills)).toMatchObject({ ok: false, nameError: NAME_HELPER });
    expect(checkNewSkill('Calligraphy', ['Naskh', ' naskh ', ''], skills)).toEqual({ ok: true, skill: { name: 'Calligraphy', archivedId: 'b', topics: ['Naskh'] } });
    expect(checkNewSkill('Swimming', ['x'], skills)).toMatchObject({ ok: false, topicErrors: [NAME_HELPER] });
  });
});

describe('health', () => {
  it('turns local times into UTC and back', () => {
    const t = { day: '2026-12-13', time: '23:10' };
    expect(fromIso(toIso(t))).toEqual(t);
    expect(clock('05:20')).toBe('5:20\u00a0AM');
  });
  it('works out the night and its errors', () => {
    const bed = { day: '2026-12-13', time: '23:10' };
    const wake = { day: '2026-12-14', time: '05:20' };
    expect(minutesBetween(bed, wake)).toBe(370);
    expect(sleepError(bed, wake)).toBeUndefined();
    expect(sleepError(bed, { day: '2026-12-13', time: '22:50' })).toBe('Waking up has to come after going to bed');
    expect(sleepError(bed, { day: '2026-12-15', time: '05:20' })).toBe('A night can be at most 24 hours');
    const other: SleepLog = { id: 'o', bedtime: toIso({ day: '2026-12-14', time: '01:00' }), wakeupTime: toIso({ day: '2026-12-14', time: '03:00' }), sleepQuality: null, date: at('2026-12-14') };
    expect(sleepError(bed, wake, [other])).toBe('This overlaps a night you’ve already logged');
    expect(sleepError(bed, wake, [other], 'o')).toBeUndefined();
  });
  it('files bed times before noon on the waking day', () => {
    expect(bedDayFor('2026-12-14', '23:10', '05:20')).toBe('2026-12-13');
    expect(bedDayFor('2026-12-14', '00:30', '06:00')).toBe('2026-12-14');
    // Bed and awake again the same evening: never opens as a 30 hour night
    expect(bedDayFor('2026-12-14', '17:00', '23:45')).toBe('2026-12-14');
    expect(bedDayFor('2026-12-14', '13:00', '12:30')).toBe('2026-12-13');
  });
  it('names the night', () => {
    expect(nightName('2026-12-14')).toBe('Sunday night');
    expect(sleepLoggedToast({ day: '2026-12-13', time: '23:00' }, { day: '2026-12-14', time: '05:30' }, now)).toBe('Sleep logged for last night');
    expect(sleepLoggedToast({ day: '2026-12-13', time: '00:30' }, { day: '2026-12-13', time: '05:30' }, now)).toBe('Sleep logged for Saturday night');
    expect(sleepLoggedToast({ day: '2026-12-14', time: '08:30' }, { day: '2026-12-14', time: '09:30' }, now)).toBe('Sleep logged for today');
    expect(sleepLoggedToast({ day: '2026-12-13', time: '17:00' }, { day: '2026-12-13', time: '23:45' }, now)).toBe('Sleep logged for Sunday');
  });
  it('starts a new night from the last one', () => {
    const last: SleepLog = { id: 'l', bedtime: toIso({ day: '2026-12-12', time: '23:40' }), wakeupTime: toIso({ day: '2026-12-13', time: '05:25' }), sleepQuality: 3, date: at('2026-12-13') };
    expect(newSleepDraft([last], now)).toMatchObject({ bed: { day: '2026-12-13', time: '23:40' }, wake: { day: '2026-12-14', time: '05:25' }, quality: null });
    // Slept 17:00 to 23:45 last time: before it comes round again, that's yesterday's, never a sleep still ahead
    const evening = { ...last, bedtime: toIso({ day: '2026-12-12', time: '17:00' }), wakeupTime: toIso({ day: '2026-12-12', time: '23:45' }) };
    expect(newSleepDraft([evening], now)).toMatchObject({ bed: { day: '2026-12-13', time: '17:00' }, wake: { day: '2026-12-13', time: '23:45' } });
    // Up before last time's wake-up, for Fajr: last night still, and they woke now
    const early = new Date(2026, 11, 14, 5, 10);
    expect(newSleepDraft([last], early)).toMatchObject({ bed: { day: '2026-12-13', time: '23:40' }, wake: { day: '2026-12-14', time: '05:10' } });
    expect(newSleepDraft(undefined, early)).toMatchObject({ bed: { day: '2026-12-13', time: '22:30' }, wake: { day: '2026-12-14', time: '05:10' } });
    expect(newSleepDraft(undefined, now)).toMatchObject({ bed: { day: '2026-12-13', time: '22:30' }, wake: { day: '2026-12-14', time: '05:30' } });
    // Last night is logged already: a nap, not the same night with an error in red
    const lastNight = { ...last, bedtime: toIso({ day: '2026-12-13', time: '22:30' }), wakeupTime: toIso({ day: '2026-12-14', time: '05:30' }) };
    expect(newSleepDraft([lastNight], new Date(2026, 11, 14, 14, 20))).toMatchObject({ bed: { day: '2026-12-14', time: '13:20' }, wake: { day: '2026-12-14', time: '14:20' } });
    expect(newSleepDraft([lastNight], new Date(2026, 11, 14, 6, 0))).toMatchObject({ bed: { day: '2026-12-14', time: '05:30' }, wake: { day: '2026-12-14', time: '06:00' } });
    // A nap yesterday, opened the next morning: last night, never another nap
    const nap = { ...last, id: 'n', bedtime: toIso({ day: '2026-12-14', time: '13:20' }), wakeupTime: toIso({ day: '2026-12-14', time: '14:20' }) };
    expect(newSleepDraft([nap, lastNight], new Date(2026, 11, 15, 6, 0))).toMatchObject({ bed: { day: '2026-12-14', time: '22:30' }, wake: { day: '2026-12-15', time: '05:30' } });
    // The nap was logged first, then the night: the next nap starts after both, wherever they stand in the list
    expect(newSleepDraft([lastNight, nap], new Date(2026, 11, 14, 15, 0))).toMatchObject({ bed: { day: '2026-12-14', time: '14:20' }, wake: { day: '2026-12-14', time: '15:00' } });
    // For a day gone by, the night that ended that morning
    expect(newSleepDraft([lastNight], new Date(2026, 11, 14, 15, 0), '2026-12-12')).toMatchObject({ bed: { day: '2026-12-11', time: '22:30' }, wake: { day: '2026-12-12', time: '05:30' } });
    // Only naps so far say nothing about their nights
    expect(newSleepDraft([nap], new Date(2026, 11, 15, 6, 0))).toMatchObject({ bed: { day: '2026-12-14', time: '22:30' }, wake: { day: '2026-12-15', time: '05:30' } });
    // Sleeping in the day after a night shift: up early today, up as usual, and before going to bed
    const shift = { ...last, bedtime: toIso({ day: '2026-12-13', time: '08:30' }), wakeupTime: toIso({ day: '2026-12-13', time: '16:00' }) };
    expect(newSleepDraft([shift], new Date(2026, 11, 14, 13, 0))).toMatchObject({ bed: { day: '2026-12-14', time: '08:30' }, wake: { day: '2026-12-14', time: '13:00' } });
    expect(newSleepDraft([shift], new Date(2026, 11, 14, 17, 0))).toMatchObject({ bed: { day: '2026-12-14', time: '08:30' }, wake: { day: '2026-12-14', time: '16:00' } });
    expect(newSleepDraft([shift], new Date(2026, 11, 14, 6, 0))).toMatchObject({ bed: { day: '2026-12-13', time: '08:30' }, wake: { day: '2026-12-13', time: '16:00' } });
    // Just past bed time: the night before, not a few minutes of tonight
    expect(newSleepDraft(undefined, new Date(2026, 11, 14, 23, 0))).toMatchObject({ bed: { day: '2026-12-13', time: '22:30' }, wake: { day: '2026-12-14', time: '05:30' } });
  });
  it('words sleep, movement and fitrah', () => {
    expect(sleepWord(4)).toBe('Rested');
    expect(sleepWord(null)).toBeNull();
    expect(foodAmount('3')).toBe('Amount: 3');
    expect(foodAmount(' a glass ')).toBe('a glass');
    expect(foodAmount('')).toBeUndefined();
    expect(amountText(30, 'minutes')).toBe('30 minutes');
    expect(amountText(1, 'laps')).toBe('1 lap');
    expect(amountText(5, 'km')).toBe('5 km');
    expect(amountText(12, null)).toBe('12');
    expect(fitrahSaveLabel(2)).toBe('Save 2 practices');
    expect(fitrahSaveLabel(1)).toBe('Save 1 practice');
  });
  it('adds up minutes moved this month, only counted in minutes', () => {
    const f = (id: string, day: string, q: number, unit: FitnessLog['quantityUnit']): FitnessLog => ({
      id,
      fitnessActivityId: 'a',
      fitnessIntensityId: null,
      quantity: q,
      quantityUnit: unit,
      date: at(day),
    });
    expect(minutesMovedThisMonth([f('a', '2026-12-14', 30, 'minutes'), f('b', '2026-12-02', 5, 'km'), f('c', '2026-11-30', 60, 'minutes')], now)).toBe(30);
  });
  it('lists one row per thing, sleep first within a day', () => {
    const groups = healthGroups(
      {
        sleep: [{ id: 's', bedtime: toIso({ day: '2026-12-13', time: '23:10' }), wakeupTime: toIso({ day: '2026-12-14', time: '05:20' }), sleepQuality: 4, date: at('2026-12-14') }],
        fitness: [
          {
            id: 'f',
            fitnessActivityId: 'w',
            fitnessActivity: { id: 'w', name: 'Walking', isDefault: true },
            fitnessIntensityId: 'i',
            fitnessIntensity: { id: 'i', name: 'MEDIUM', label: 'Medium', sortOrder: 2 },
            quantity: 30,
            quantityUnit: 'minutes',
            date: at('2026-12-14'),
          },
        ],
        nutrition: [{ id: 'n', nutritionFoodId: 'h', nutritionFood: { id: 'h', name: 'Honey', isDefault: true }, quantity: 'a spoonful', date: at('2026-12-13') }],
        fitrah: [{ id: 'r', practices: [{ practice: { id: 'p', name: 'Miswak', isDefault: true } }], date: at('2026-12-14') }],
      },
      now
    );
    expect(groups.map((g) => g.title)).toEqual(['Today', 'Sunday 13 December']);
    expect(groups[0]!.items.map((r) => r.kind)).toEqual(['sleep', 'move', 'fitrah']);
    expect(groups[0]!.items.map(rowText)).toEqual([
      { title: 'Sleep', subtitle: '6 hr 10 min · 11:10\u00a0PM to 5:20\u00a0AM · Rested' },
      { title: 'Walking', subtitle: '30 minutes · Moderate' },
      { title: 'Fitrah', subtitle: 'Miswak' },
    ]);
    expect(rowText(groups[1]!.items[0]!)).toEqual({ title: 'Honey', subtitle: 'a spoonful' });
  });
});
