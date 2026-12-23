import { AxiosError, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import type { User } from '@/api/types';
import { matchRoute } from '@/api/validation';
import reference from '@/ledger/reference.json';
import { RoutineWorld } from './routine-world';

/**
 * A small working copy of the API for the test copy and the phone preview
 * builds: accounts with a believable history, held in memory, where every
 * write really happens (a prayer logged stays logged, a new skill opens).
 * The smoke suite's server (smoke/__testutils__/server.ts) has one tidy entry
 * per area and answers no writes; this one is for looking at the app as
 * someone living with it sees it. Never part of a real build.
 *
 * - rich: ten weeks of use, an ordinary busy day
 * - long: the longest names, titles, notes and numbers the API accepts, in quantity
 * - fresh: joined today, nothing logged
 * - returning: a full autumn, then nothing for the last few days
 * - years: rich, and more than two years of it, for the past years in Rhythm
 */
export type WorldKind = 'rich' | 'long' | 'fresh' | 'returning' | 'years' | 'week';
export const WORLDS: readonly WorldKind[] = ['rich', 'long', 'fresh', 'returning', 'years', 'week'];
/** How many days back each account goes. */
const HISTORY = 74;
/** Joined a few days ago: how a first week looks. */
const FIRST_WEEK = 4;
const historyOf = (kind: WorldKind) => (kind === 'years' ? YEARS : kind === 'week' ? FIRST_WEEK : HISTORY);
const YEARS = 800;

type Row = Record<string, any>;
const DAY_MS = 86_400_000;
const iso = (day: string) => `${day}T00:00:00.000Z`;
const addDays = (day: string, n: number) => new Date(Date.parse(iso(day)) + n * DAY_MS).toISOString().slice(0, 10);
const weekday = (day: string) => new Date(iso(day)).getUTCDay();

/** The same "random" numbers every time, so two screenshots of one page match. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const LISTS = {
  'prayer-locations': { model: 'prayerLocation', field: 'prayerLocation' },
  'other-prayer-types': { model: 'otherPrayerType', field: 'otherPrayerType' },
  'dhikr-types': { model: 'dhikrType', field: 'dhikrType' },
  'fasting-types': { model: 'fastingType', field: 'fastingType' },
  'charity-types': { model: 'charityType', field: 'charityType' },
  'islamic-study-subjects': { model: 'islamicStudySubject', field: 'subject' },
  'study-modes': { model: 'studyMode', field: 'studyMode' },
  'fitness-activities': { model: 'fitnessActivity', field: 'fitnessActivity' },
  'nutrition-foods': { model: 'nutritionFood', field: 'nutritionFood' },
  'fitrah-practices': { model: 'fitrahPractice', field: 'practice' },
} as const;
type ListName = keyof typeof LISTS;

/** Names someone might really type, at the lengths that break layouts. */
const LONG_ITEMS: Partial<Record<ListName, string[]>> = {
  'prayer-locations': ['University prayer room on the third floor of the library', 'Grandmother’s house in Hyderabad'],
  'other-prayer-types': ['Two rakahs after every wudu, whenever I remember to'],
  'dhikr-types': ['Subhanallahi wa bihamdihi, subhanallahil-adhim', 'La hawla wa la quwwata illa billah'],
  'fasting-types': ['Voluntary fast with the family before Ramadan begins'],
  'charity-types': ['Monthly sponsorship for the orphanage in Khartoum'],
  'islamic-study-subjects': ['Riyad as-Salihin with Shaykh Abdurrahman on Tuesday evenings'],
  'study-modes': ['Listening on the commute to and from work'],
  'fitness-activities': ['Strength and conditioning with the neighbourhood group'],
  'nutrition-foods': ['Home-made talbinah with barley, milk and a spoon of honey'],
  'fitrah-practices': ['Oil and comb hair and beard before Jumu’ah'],
};

const ref = (name: string, label: string, sortOrder: number) => ({ id: `r-${name}`, name, label, sortOrder });
const STATUSES = [ref('PRAYED_ON_TIME', 'Prayed on Time', 1), ref('PRAYED_LATE', 'Prayed Late', 2), ref('QADA', 'Qada', 3), ref('MISSED', 'Missed', 4)];
const QURAN_TYPES = [ref('RECITATION', 'Recitation', 1), ref('MEMORIZATION', 'Memorization', 2), ref('REVISION', 'Revision', 3), ref('TAFSIR', 'Tafsir', 4), ref('TRANSLATION', 'Translation', 5), ref('LISTENING', 'Listening', 6)];
const PRIORITIES = [ref('HIGH', 'High', 1), ref('MEDIUM', 'Medium', 2), ref('LOW', 'Low', 3)];
const TASK_STATUSES = [ref('NOT_STARTED', 'Not Started', 1), ref('IN_PROGRESS', 'In Progress', 2), ref('COMPLETED', 'Completed', 3)];
const INTENSITIES = [
  { ...ref('LOW', 'Low', 1), id: 'fi-low' },
  { ...ref('MEDIUM', 'Medium', 2), id: 'fi-med' },
  { ...ref('HIGH', 'High', 3), id: 'fi-high' },
];
const SURAHS = (reference.surahs as [string, string, string, number, number, number][]).map(([name, arabicName, meaning, verseCount, juzStart, juzEnd], i) => ({ number: i + 1, name, arabicName, meaning, verseCount, juzStart, juzEnd }));
const FIVE = ['FAJR', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA'] as const;
const AREAS = ['prayer', 'quran', 'dhikr', 'fasting', 'charity', 'study', 'skills', 'health', 'tasks'] as const;

/** Each tracking list: its table, and how a row's references are filled in. */
const TRACKING = ['prayers/daily', 'prayers/other', 'quran', 'dhikr', 'fasting', 'charity', 'islamic-study', 'skills', 'sleep', 'fitness', 'nutrition', 'fitrah-practices', 'intentions', 'tasks'] as const;
type Table = (typeof TRACKING)[number];

export class World {
  readonly tables: Record<Table, Row[]>;
  readonly lists: Record<ListName, Row[]>;
  skills: Row[] = [];
  topics: Row[] = [];
  intentions: Row[] = [];
  user: User;
  config: Row;
  private next = 1;
  readonly routine: RoutineWorld;

  constructor(
    readonly kind: WorldKind,
    readonly today: string,
    user: User,
  ) {
    const joined = kind === 'fresh' ? today : addDays(today, -historyOf(kind));
    this.user = { ...user, createdAt: `${joined}T09:00:00.000Z`, ...(kind === 'long' ? { displayName: 'Abdurrahman Muhammad Al-Husseini ibn Yusuf', city: 'Thiruvananthapuram', country: 'United Kingdom of Great Britain and Northern Ireland' } : null) };
    this.tables = Object.fromEntries(TRACKING.map((t) => [t, []])) as unknown as Record<Table, Row[]>;
    this.lists = Object.fromEntries(
      Object.entries(LISTS).map(([list, { model }]) => [
        list,
        [
          ...(reference.lists as Record<string, Row[]>)[model]!.map((r, i) => ({ id: `${model}-${i}`, isDefault: true, userId: null, isActive: true, archivedAt: null, ...r, ...(list === 'dhikr-types' ? { arabicText: r.arabicText ?? null } : null) })),
          ...(kind === 'long' ? (LONG_ITEMS[list as ListName] ?? []) : []).map((name, i) => ({ id: `${model}-own-${i}`, name, isDefault: false, userId: user.id, isActive: true, archivedAt: null, ...(list === 'other-prayer-types' ? { requiresRakahCount: true } : null), ...(list === 'dhikr-types' ? { arabicText: null } : null) })),
        ],
      ]),
    ) as unknown as Record<ListName, Row[]>;
    this.config = {
      id: 'cfg-1', calculationMode: 'AUTOMATIC', apiMethod: 'KARACHI', manualFajr: null, manualZuhr: null, manualAsr: null, manualMaghrib: null, manualIsha: null,
      fajrAdjustment: 0, zuhrAdjustment: 0, asrAdjustment: 0, maghribAdjustment: 0, ishaAdjustment: 0, lastFetchedAt: `${today}T00:10:00.000Z`,
    };
    this.routine = new RoutineWorld(today, (day) => this.summary(day) as never);
    if (kind !== 'fresh') this.fill();
  }

  private id(prefix: string) {
    return `${prefix}-${this.next++}`;
  }
  private item(list: ListName, name: string): string {
    return (this.lists[list].find((r) => r.name === name) ?? this.lists[list][0]!).id;
  }
  private put(table: Table, day: string, row: Row) {
    // A new account has nothing from before it began
    if (this.kind === 'week' && day < addDays(this.today, -FIRST_WEEK)) return;
    this.tables[table].push({ id: this.id(table.replace('/', '-')), notes: null, ...row, date: iso(day) });
  }

  private fill() {
    const long = this.kind === 'long';
    const rnd = seeded(long ? 11 : 7);
    const skillNames = long
      ? ['Conversational Arabic for speaking with my grandparents and their neighbours', 'Photography', 'Woodworking with hand tools: joints, planes and finishing', 'TypeScript', 'Calligraphy in the Naskh and Thuluth scripts']
      : ['Arabic grammar', 'Photography', 'Swimming'];
    this.skills = skillNames.map((name, i) => ({ id: `sk-${i}`, name, archivedAt: null }));
    const topicNames = long
      ? ['Verb forms one to ten, with the weak verbs and their exceptions', 'Broken plurals', 'Reading unvowelled text aloud', 'Everyday greetings', 'Numbers and counted nouns', 'Letters of the alphabet']
      : ['Verb forms', 'Broken plurals', 'Everyday greetings', 'Numbers'];
    this.topics = topicNames.map((name, i) => ({ id: `to-${i}`, skillId: 'sk-0', name, isPending: i < topicNames.length - 2, archivedAt: null }));
    const intentionNames = long
      ? ['Be gentle at home, especially in the hour after work when I am tired and short with everyone', 'Pray Fajr in the masjid', 'Call my mother every other day and really listen instead of multitasking', 'Less phone after Isha']
      : ['Be gentle at home', 'Pray Fajr in the masjid', 'Less phone after Isha'];
    this.intentions = intentionNames.map((name, i) => ({ id: `in-${i}`, name, archivedAt: null }));

    const last = this.kind === 'returning' ? 5 : 1;
    const history = historyOf(this.kind);
    this.routine.fill(seeded(5), { long, days: history, quiet: this.kind === 'returning', istighfar: this.item('dhikr-types', 'Istighfar') });
    for (let back = history; back >= last; back--) {
      const day = addDays(this.today, -back);
      const wd = weekday(day);
      const energy = rnd();
      if (energy < 0.08) continue;
      FIVE.forEach((name, i) => {
        const r = rnd();
        if (r > 0.55 + energy * 0.45) return;
        const s = rnd();
        this.put('prayers/daily', day, {
          prayerName: name === 'ZUHR' && wd === 5 ? 'JUMMAH' : name,
          prayerStatusId: s < 0.72 ? 'r-PRAYED_ON_TIME' : s < 0.88 ? 'r-PRAYED_LATE' : s < 0.95 ? 'r-QADA' : 'r-MISSED',
          prayerLocationId: this.item('prayer-locations', i === 1 || rnd() < 0.3 ? (wd === 5 ? 'Masjid' : 'Work') : rnd() < 0.3 ? 'Masjid' : 'Home'),
          khushuRating: rnd() < 0.5 ? 2 + Math.floor(rnd() * 4) : null,
        });
      });
      if (rnd() < 0.3) this.put('prayers/other', day, { otherPrayerTypeId: this.item('other-prayer-types', rnd() < 0.6 ? 'Witr' : 'Duha'), rakahs: rnd() < 0.6 ? 3 : 2 });
      if (rnd() < 0.55) {
        const s = SURAHS[wd === 5 ? 17 : [1, 35, 66, 17, 11, 54][Math.floor(rnd() * 6)]!]!;
        this.put('quran', day, { surahNumber: s.number, surahName: s.name, quranActivityTypeId: rnd() < 0.7 ? 'r-RECITATION' : 'r-MEMORIZATION', versesCount: 5 + Math.floor(rnd() * 25), juzzNumber: s.juzStart });
      }
      if (rnd() < 0.45) this.put('dhikr', day, { dhikrTypeId: this.item('dhikr-types', rnd() < 0.5 ? 'Istighfar' : 'Subhanallah'), count: rnd() < 0.5 ? 100 : 33 });
      if ((wd === 1 || wd === 4) && rnd() < 0.4) this.put('fasting', day, { fastingTypeId: this.item('fasting-types', 'Monday or Thursday') });
      if (rnd() < 0.2) this.put('charity', day, { charityTypeId: this.item('charity-types', rnd() < 0.5 ? 'Sadaqah' : 'Helping someone') });
      if (rnd() < 0.35) this.put('islamic-study', day, { subjectId: this.item('islamic-study-subjects', rnd() < 0.5 ? 'Seerah' : 'Hadith'), studyModeId: this.item('study-modes', rnd() < 0.5 ? 'Book' : 'Podcast'), durationMins: 15 + Math.floor(rnd() * 4) * 15 });
      if (rnd() < 0.18) this.put('skills', day, { skillId: rnd() < 0.7 ? 'sk-0' : 'sk-1', skillTopicId: null, progress: Math.min(100, 25 * Math.round((HISTORY - Math.min(back, HISTORY)) / 22)) });
      if (rnd() < 0.55) this.sleep(day, 21.6 + rnd() * 2, 5 + rnd() * 1.4, 2 + Math.floor(rnd() * 4));
      if (rnd() < 0.4) this.put('fitness', day, { fitnessActivityId: this.item('fitness-activities', rnd() < 0.6 ? 'Walking' : 'Running'), fitnessIntensityId: 'fi-low', quantity: 20 + Math.floor(rnd() * 5) * 10, quantityUnit: 'minutes' });
      if (rnd() < 0.25) this.put('nutrition', day, { nutritionFoodId: this.item('nutrition-foods', rnd() < 0.6 ? 'Dates' : 'Honey'), quantity: rnd() < 0.5 ? '3' : null });
      if (rnd() < 0.2) this.fitrah(day, ['Miswak']);
      if (rnd() < 0.35) this.task(day, ['Read with the children', 'Visit Uncle Yusuf', 'Return the library books', 'Fix the kitchen tap'][Math.floor(rnd() * 4)]!, 'COMPLETED');
    }
    this.put('intentions', addDays(this.today, -2), { intentionId: 'in-0', startDate: iso(addDays(this.today, -2)), endDate: iso(addDays(this.today, 4)) });
    this.put('intentions', addDays(this.today, -20), { intentionId: 'in-1', startDate: iso(addDays(this.today, -20)), endDate: iso(addDays(this.today, -6)) });
    if (this.kind === 'returning') return;

    // Today, two o'clock: Fajr and what usually follows it, Dhuhr just come in
    const t = this.today;
    const note = 'Slept through the first alarm but made it before sunrise. The house was quiet and I stayed on the mat for a while afterwards, which I would like to do more often. Asked for patience with the children, and for my father’s health.';
    this.put('prayers/daily', t, { prayerName: 'FAJR', prayerStatusId: 'r-PRAYED_ON_TIME', prayerLocationId: long ? 'prayerLocation-own-0' : this.item('prayer-locations', 'Home'), khushuRating: 4, notes: long ? note : null });
    this.put('quran', t, { surahNumber: 18, surahName: 'Al-Kahf', quranActivityTypeId: 'r-RECITATION', versesCount: 10, juzzNumber: 15 });
    this.put('dhikr', t, { dhikrTypeId: this.item('dhikr-types', 'Istighfar'), count: 100 });
    this.sleep(t, 22.5, 5.25, 4);
    this.task(t, long ? 'Ring the clinic about Abbu’s appointment, ask whether the results can be posted, and find out if the earlier slot on Thursday is still free' : 'Call my mother', 'NOT_STARTED', 'HIGH', 'in-0');
    this.task(t, 'Read with the children', 'IN_PROGRESS', 'MEDIUM');
    this.task(t, 'Water the plants', 'COMPLETED', 'LOW');
    this.task(addDays(t, 1), 'Prepare for the halaqah', 'NOT_STARTED', 'MEDIUM');
    this.task(addDays(t, 2), 'Groceries for the weekend', 'NOT_STARTED', null);
    this.task(addDays(t, -1), 'Post the parcel to Hyderabad', 'NOT_STARTED', null);
    this.task(addDays(t, -10), 'Book the dentist', 'NOT_STARTED', null);
    this.task(addDays(t, 4), 'Buy a gift for Maryam', 'NOT_STARTED', null);
    if (!long) return;
    this.put('prayers/other', t, { otherPrayerTypeId: 'otherPrayerType-own-0', rakahs: 12, notes: note });
    this.put('prayers/other', t, { otherPrayerTypeId: this.item('other-prayer-types', 'Tahajjud'), rakahs: 8 });
    this.put('quran', t, { surahNumber: 2, surahName: 'Al-Baqarah', quranActivityTypeId: 'r-MEMORIZATION', versesCount: 286, juzzNumber: 1, notes: note });
    this.put('dhikr', t, { dhikrTypeId: 'dhikrType-own-0', count: 100_000 });
    this.put('dhikr', t, { dhikrTypeId: 'dhikrType-own-1', count: 12_345 });
    this.put('fasting', t, { fastingTypeId: 'fastingType-own-0', notes: note });
    this.put('charity', t, { charityTypeId: 'charityType-own-0', notes: note });
    this.put('charity', t, { charityTypeId: this.item('charity-types', 'A kind word') });
    this.put('islamic-study', t, { subjectId: 'islamicStudySubject-own-0', studyModeId: 'studyMode-own-0', durationMins: 1_440, notes: note });
    this.put('skills', t, { skillId: 'sk-0', skillTopicId: 'to-0', progress: 75, notes: note });
    this.put('fitness', t, { fitnessActivityId: 'fitnessActivity-own-0', fitnessIntensityId: 'fi-high', quantity: 1_000_000, quantityUnit: 'steps', notes: note });
    this.put('nutrition', t, { nutritionFoodId: 'nutritionFood-own-0', quantity: 'Two large bowls and a little more for the kids', notes: note });
    this.fitrah(t, ['Miswak', 'Clipping nails', 'Trimming the moustache', 'Oil and comb hair and beard before Jumu’ah']);
    this.put('intentions', t, { intentionId: 'in-2', startDate: iso(t), endDate: null });
    for (let i = 0; i < 9; i++) this.task(t, ['Email the school', 'Pay the electricity bill before the reminder comes', 'Tidy the prayer corner', 'Book the plumber', 'Send the photographs from Eid to everyone who asked for them', 'Groceries', 'Iron clothes for Jumu’ah', 'Finish chapter four', 'Charge the torch'][i]!, i > 5 ? 'COMPLETED' : 'NOT_STARTED', i % 3 === 0 ? 'HIGH' : 'LOW');
  }

  private sleep(day: string, bed: number, wake: number, sleepQuality: number) {
    // The account lives at UTC+5:30, as Pune does
    const at = (d: string, h: number) => new Date(Date.parse(iso(d)) + (h - 5.5) * 3_600_000).toISOString();
    this.put('sleep', day, { bedtime: at(addDays(day, -1), bed), wakeupTime: at(day, wake), sleepQuality });
  }
  private fitrah(day: string, names: string[]) {
    this.put('fitrah-practices', day, { practiceIds: names.map((n) => this.item('fitrah-practices', n)) });
  }
  private task(day: string, title: string, status: string, priority: string | null = null, intentionId: string | null = null) {
    this.put('tasks', day, { title, intentionId, taskPriorityId: priority && `r-${priority}`, taskStatusId: `r-${status}` });
  }

  // ---- Reading -------------------------------------------------------------

  private find(list: ListName, id: unknown) {
    return this.lists[list].find((r) => r.id === id) ?? null;
  }
  private counted<T extends Row>(rows: T[], used: (r: T) => number, archived: boolean): Row[] {
    return rows.filter((r) => archived || !r.archivedAt).map((r) => ({ ...r, usageCount: used(r) }));
  }
  private uses(id: string): number {
    return TRACKING.reduce((n, t) => n + this.tables[t].filter((r) => Object.entries(r).some(([k, v]) => k !== 'id' && (v === id || (Array.isArray(v) && v.includes(id))))).length, 0);
  }

  hydrate(table: Table, r: Row): Row {
    switch (table) {
      case 'prayers/daily':
        return { ...r, prayerStatus: STATUSES.find((s) => s.id === r.prayerStatusId) ?? null, prayerLocation: this.find('prayer-locations', r.prayerLocationId) };
      case 'prayers/other':
        return { ...r, rakahs: r.rakahs ?? null, otherPrayerType: this.find('other-prayer-types', r.otherPrayerTypeId) };
      case 'quran':
        return { ...r, juzzNumber: r.juzzNumber ?? null, surahName: SURAHS[r.surahNumber - 1]!.name, quranActivityType: QURAN_TYPES.find((q) => q.id === r.quranActivityTypeId) };
      case 'dhikr':
        return { ...r, dhikrType: this.find('dhikr-types', r.dhikrTypeId) };
      case 'fasting':
        return { ...r, fastingType: this.find('fasting-types', r.fastingTypeId) };
      case 'charity':
        return { ...r, charityType: this.find('charity-types', r.charityTypeId) };
      case 'islamic-study':
        return { ...r, subject: this.find('islamic-study-subjects', r.subjectId), studyMode: this.find('study-modes', r.studyModeId) };
      case 'skills':
        return { ...r, skillTopicId: r.skillTopicId ?? null, skill: this.skills.find((s) => s.id === r.skillId), skillTopic: this.topics.find((t) => t.id === r.skillTopicId) ?? null };
      case 'sleep':
        return { ...r, sleepQuality: r.sleepQuality ?? null };
      case 'fitness':
        return { ...r, quantityUnit: r.quantityUnit ?? null, fitnessIntensityId: r.fitnessIntensityId ?? null, fitnessActivity: this.find('fitness-activities', r.fitnessActivityId), fitnessIntensity: INTENSITIES.find((i) => i.id === r.fitnessIntensityId) ?? null };
      case 'nutrition':
        return { ...r, quantity: r.quantity ?? null, nutritionFood: this.find('nutrition-foods', r.nutritionFoodId) };
      case 'fitrah-practices':
        return { ...r, practices: (r.practiceIds as string[]).map((practiceId) => ({ practiceId, practice: this.find('fitrah-practices', practiceId) })) };
      case 'intentions':
        return { ...r, startDate: r.startDate ?? null, endDate: r.endDate ?? null, intention: this.intentions.find((i) => i.id === r.intentionId) ?? null };
      case 'tasks':
        return {
          ...r,
          intentionId: r.intentionId ?? null,
          taskPriorityId: r.taskPriorityId ?? null,
          taskStatusId: r.taskStatusId ?? 'r-NOT_STARTED',
          intention: this.intentions.find((i) => i.id === r.intentionId) ?? null,
          taskPriority: PRIORITIES.find((p) => p.id === r.taskPriorityId) ?? null,
          taskStatus: TASK_STATUSES.find((s) => s.id === (r.taskStatusId ?? 'r-NOT_STARTED')),
        };
    }
  }

  private read(table: Table, q: Record<string, string | undefined>) {
    const { startDate: a, endDate: b } = q;
    const rows = this.tables[table]
      .filter((r) => {
        const from = (r.startDate ?? r.date).slice(0, 10);
        const to = table === 'intentions' ? (r.startDate && !r.endDate ? '9999' : (r.endDate ?? r.date).slice(0, 10)) : from;
        return (!a || to >= a) && (!b || from <= b);
      })
      .sort((x, y) => y.date.localeCompare(x.date) || Number(y.id.split('-').pop()) - Number(x.id.split('-').pop()));
    const limit = Number(q.limit ?? 20);
    const at = Number(q.page ?? 1);
    return { items: rows.slice((at - 1) * limit, at * limit).map((r) => this.hydrate(table, r)), total: rows.length, page: at, totalPages: Math.ceil(rows.length / limit), limit };
  }
  private on(table: Table, day: string) {
    return this.read(table, { startDate: day, endDate: day, limit: '100' }).items.reverse();
  }

  private summary(date: string) {
    return {
      date, dailyPrayers: this.on('prayers/daily', date), otherPrayers: this.on('prayers/other', date), quran: this.on('quran', date), dhikr: this.on('dhikr', date), fasting: this.on('fasting', date), charity: this.on('charity', date),
      islamicStudy: this.on('islamic-study', date), skills: this.on('skills', date), fitness: this.on('fitness', date), nutrition: this.on('nutrition', date), sleep: this.on('sleep', date), fitrahPractices: this.on('fitrah-practices', date), tasks: this.on('tasks', date), intentions: this.on('intentions', date), routine: this.routine.on(date),
    };
  }

  private insights(startDate: string, endDate: string) {
    const all = (t: Table) => this.read(t, { startDate, endDate, limit: '100000' }).items;
    const tally = (rows: Row[], of: (r: Row) => Row | null | undefined, n: (r: Row) => number = () => 1) => {
      const m = new Map<string, Row>();
      for (const r of rows) {
        const item = of(r);
        if (!item) continue;
        const e = m.get(item.id) ?? { id: item.id, name: item.name, label: item.label, isDefault: !!item.isDefault, count: 0, on: new Set<string>() };
        e.count += n(r);
        e.on.add(r.date);
        m.set(item.id, e);
      }
      return [...m.values()].sort((x, y) => y.count - x.count).map(({ on, ...e }): Row => ({ ...e, days: on.size, minutes: e.count, verses: e.count, nights: e.count }));
    };
    const days = (rows: Row[]) => new Set(rows.map((r) => r.date)).size;
    const sum = (rows: Row[], f: string) => rows.reduce((n, r) => n + r[f], 0);
    const prayers = all('prayers/daily').filter((r) => r.prayerStatusId !== 'r-MISSED');
    const slot = (r: Row) => (r.prayerName === 'JUMMAH' ? 'ZUHR' : r.prayerName);
    const other = all('prayers/other');
    const quran = all('quran');
    const dhikr = all('dhikr');
    const study = all('islamic-study');
    const skillLogs = all('skills');
    const sleep = all('sleep');
    const minutes = all('fitness').filter((r) => r.quantityUnit === 'minutes');
    const done = all('tasks').filter((r) => r.taskStatusId === 'r-COMPLETED');
    const byArea: Record<(typeof AREAS)[number], Row[]> = {
      prayer: [...prayers, ...other], quran, dhikr, fasting: all('fasting'), charity: all('charity'), study, skills: skillLogs, health: [...sleep, ...all('fitness'), ...all('nutrition'), ...all('fitrah-practices')], tasks: done,
    };
    const dates = [...new Set(Object.values(byArea).flat().map((r) => r.date.slice(0, 10) as string))].sort();
    const on = (rows: Row[], d: string) => rows.filter((r) => r.date.slice(0, 10) === d);
    const nights = sleep.map((r) => Math.round((Date.parse(r.wakeupTime) - Date.parse(r.bedtime)) / 60_000)).sort((x, y) => x - y);
    const ratings = (rows: Row[], f: string) => [1, 2, 3, 4, 5].map((n) => ({ n, c: rows.filter((r) => r[f] === n).length })).filter((x) => x.c);
    return {
      startDate, endDate,
      days: dates.map((date) => ({ date, areas: AREAS.filter((a) => on(byArea[a], date).length), prayers: new Set(on(prayers, date).map(slot)).size, quranVerses: sum(on(quran, date), 'versesCount'), tasksDone: on(done, date).length })),
      prayers: {
        logged: prayers.length, days: days(prayers),
        byPrayer: FIVE.map((name) => ({ name, days: days(prayers.filter((r) => slot(r) === name)) })),
        byStatus: STATUSES.map((s) => ({ name: s.name, label: s.label, count: prayers.filter((r) => r.prayerStatusId === s.id).length })).filter((s) => s.count),
        byLocation: tally(prayers, (r) => r.prayerLocation), byRating: ratings(prayers, 'khushuRating').map(({ n, c }) => ({ rating: n, count: c })), other: tally(other, (r) => r.otherPrayerType),
      },
      quran: { verses: sum(quran, 'versesCount'), days: days(quran), byActivity: tally(quran, (r) => r.quranActivityType, (r) => r.versesCount), bySurah: tally(quran, (r) => ({ id: String(r.surahNumber), name: r.surahName }), (r) => r.versesCount).map((r) => ({ surahNumber: Number(r.id), surahName: r.name, verses: r.count })) },
      dhikr: { count: sum(dhikr, 'count'), days: days(dhikr), byType: tally(dhikr, (r) => r.dhikrType, (r) => r.count) },
      fasting: { count: byArea.fasting.length, byType: tally(byArea.fasting, (r) => r.fastingType) },
      charity: { count: byArea.charity.length, byType: tally(byArea.charity, (r) => r.charityType) },
      study: { minutes: sum(study, 'durationMins'), sessions: study.length, days: days(study), bySubject: tally(study, (r) => r.subject, (r) => r.durationMins) },
      skills: this.skills
        .map((s) => {
          const logs = skillLogs.filter((l) => l.skillId === s.id).reverse();
          const before = this.tables.skills.filter((l) => l.skillId === s.id && l.date.slice(0, 10) < startDate).pop();
          const topics = this.topics.filter((t) => t.skillId === s.id && !t.archivedAt);
          return { id: s.id, name: s.name, archived: !!s.archivedAt, progressBefore: before?.progress ?? null, firstProgress: logs[0]?.progress ?? null, lastProgress: logs[logs.length - 1]?.progress ?? null, entries: logs.length, topicsCovered: topics.filter((t) => !t.isPending).length, topicsTotal: topics.length };
        })
        .filter((s) => s.entries),
      health: {
        days: days(byArea.health),
        sleep: { nights: sleep.length, typicalMinutes: nights[Math.floor(nights.length / 2)] ?? null, byQuality: ratings(sleep, 'sleepQuality').map(({ n, c }) => ({ quality: n, nights: c })) },
        movement: { minutes: sum(minutes, 'quantity'), days: days(minutes), byActivity: tally(minutes, (r) => r.fitnessActivity, (r) => r.quantity) },
        foods: tally(all('nutrition'), (r) => r.nutritionFood),
        fitrah: tally(all('fitrah-practices').flatMap((r) => r.practices.map((p: Row) => ({ date: r.date, p: p.practice }))), (r) => r.p),
      },
      tasks: { done: done.length },
      intentions: all('intentions').map((h) => ({ id: h.id, intentionId: h.intentionId, name: h.intention?.name ?? '', startDate: h.startDate?.slice(0, 10) ?? null, endDate: h.endDate?.slice(0, 10) ?? null, date: h.date.slice(0, 10), tasksDone: done.filter((t) => t.intentionId === h.intentionId).length })),
    };
  }

  times() {
    const base = { fajr: '05:38', zuhr: '12:33', asr: '15:42', maghrib: '18:04', isha: '19:32' };
    const shift = (hhmm: string, by: number) => {
      const m = Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3)) + by;
      return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    };
    const cap = (k: string) => k[0]!.toUpperCase() + k.slice(1);
    const manual = this.config.calculationMode === 'MANUAL';
    const five = Object.fromEntries(Object.entries(base).map(([k, v]) => [k, manual ? (this.config[`manual${cap(k)}`] ?? v) : shift(v, this.config[`${k}Adjustment`])]));
    return { date: this.today, ...five, sunrise: '06:55', tomorrowFajr: '05:39', jumuah: weekday(this.today) === 5 ? five.zuhr : null, timezone: 'Asia/Kolkata', stale: false, source: manual ? 'MANUAL' : 'API' };
  }

  // ---- Answering -----------------------------------------------------------

  /** The answer's `data`; undefined when the route isn't one this world has. */
  answer(method: string, route: string, url: string, q: Record<string, string | undefined>, body: Row): unknown {
    const parts = url.split('?')[0]!.split('/').filter(Boolean);
    const archived = q.includeArchived === 'true';
    if (route.startsWith(`${method} /reference/`)) {
      const name = parts[1];
      if (name === 'countries') return (reference.countries as [string, string][]).map(([n, code]) => ({ name: n, code }));
      return ({ 'prayer-statuses': STATUSES, 'quran-activity-types': QURAN_TYPES, 'fitness-intensities': INTENSITIES, surahs: SURAHS, 'task-statuses': TASK_STATUSES, 'task-priorities': PRIORITIES } as Row)[name!];
    }
    if (parts[0] === 'prayer-times') {
      if (method === 'PUT' || method === 'PATCH') this.config = { ...this.config, ...body, ...(method === 'PATCH' ? Object.fromEntries(Object.entries(body).map(([k, v]) => [k.endsWith('Adjustment') ? k : `${k}Adjustment`, v])) : null) };
      return parts[1] === 'config' || parts[1] === 'adjustments' ? this.config : this.times();
    }
    if (parts[0] === 'users' || parts[0] === 'auth') return this.account(method, parts, body);
    if (parts[0] === 'customization') return this.customization(method, parts, body, archived);
    if (route === 'GET /tracking/summary') return this.summary(q.date ?? this.today);
    if (route === 'GET /tracking/summary/insights') return this.routine.insights(this.insights(q.startDate!, q.endDate!));
    if (route === 'GET /tracking/summary/first-day') return { date: TRACKING.flatMap((t) => this.tables[t].map((r) => r.date.slice(0, 10) as string)).sort()[0] ?? null };
    if (parts[0] === 'routine') return this.routine.answer(method, parts, body);
    if (route === 'GET /tracking/summary/days') {
      const days = this.insights(q.startDate!, q.endDate!).days.map((d) => ({ date: d.date, total: d.areas.length, counts: Object.fromEntries(d.areas.map((a) => [a, 1])) }));
      return { startDate: q.startDate, endDate: q.endDate, days };
    }
    if (parts[0] !== 'tracking') return undefined;
    const table = (parts[1] === 'prayers' ? `prayers/${parts[2]}` : parts[1]) as Table;
    const id = parts[1] === 'prayers' ? parts[3] : parts[2];
    const rows = this.tables[table];
    if (!rows) return undefined;
    if (method === 'GET') return this.read(table, q);
    if (method === 'DELETE') {
      this.tables[table] = rows.filter((r) => r.id !== id);
      return null;
    }
    const dated = { ...body };
    for (const k of ['date', 'startDate', 'endDate']) if (typeof dated[k] === 'string') dated[k] = iso(dated[k].slice(0, 10));
    if (method === 'POST') {
      const row: Row = { id: this.id(table.replace('/', '-')), notes: null, ...dated, date: dated.date ?? iso(this.today) };
      rows.push(row);
      return this.hydrate(table, row);
    }
    const row = rows.find((r) => r.id === id);
    if (!row) return undefined;
    Object.assign(row, dated);
    return this.hydrate(table, row);
  }

  private account(method: string, parts: string[], body: Row): unknown {
    const path = `${method} ${parts.join('/')}`;
    const tokens = { accessToken: 'access-demo', refreshToken: 'refresh-demo' };
    const stamp = `${this.today}T08:00:00.000Z`;
    switch (path) {
      case 'GET auth/session':
      case 'GET users/profile':
        return this.user;
      case 'PUT users/profile':
      case 'POST users/onboarding':
        this.user = { ...this.user, ...body, isOnboarded: true };
        return this.user;
      case 'GET users/onboarding/status':
        return { isOnboarded: this.user.isOnboarded };
      case 'GET auth/sessions':
        return [
          { id: 'se-1', deviceName: 'iPhone · iOS 26', appVersion: '1.0.0', userAgent: null, ipAddress: null, createdAt: stamp, lastUsedAt: stamp, current: true },
          { id: 'se-2', deviceName: 'Chrome on Windows', appVersion: null, userAgent: null, ipAddress: null, createdAt: stamp, lastUsedAt: `${addDays(this.today, -1)}T18:00:00.000Z`, current: false },
          ...(this.kind === 'long' ? [{ id: 'se-3', deviceName: 'Samsung Galaxy Tab S10 Ultra 5G · Android 16', appVersion: '1.0.0', userAgent: null, ipAddress: null, createdAt: stamp, lastUsedAt: `${addDays(this.today, -30)}T18:00:00.000Z`, current: false }] : []),
        ];
      case 'POST auth/login':
      case 'POST auth/verify-email':
      case 'POST auth/reset-password':
      case 'PUT auth/password':
        return { user: this.user, tokens };
      case 'POST auth/refresh':
        return tokens;
      case 'POST auth/register':
        return { email: body.email, message: 'Code sent' };
      case 'POST auth/verify-reset-otp':
        return { resetToken: 'reset-demo', expiresInSeconds: 600 };
      case 'POST auth/logout':
      case 'POST auth/logout-all':
        return null;
      default:
        return method === 'DELETE' ? null : { message: 'Done' };
    }
  }

  private customization(method: string, parts: string[], body: Row, archived: boolean): unknown {
    const [, list, id, sub, topicId, topicAct] = parts;
    const change = (rows: Row[], rowId: string | undefined, act: string | undefined, make: Row): unknown => {
      if (method === 'POST' && !rowId) {
        const row = { id: this.id(list!), archivedAt: null, ...make, ...body };
        rows.push(row);
        return { ...row, usageCount: 0 };
      }
      const row = rows.find((r) => r.id === rowId);
      if (!row) return undefined;
      if (method === 'DELETE') {
        rows.splice(rows.indexOf(row), 1);
        return null;
      }
      if (act === 'archive') row.archivedAt = `${this.today}T08:00:00.000Z`;
      else if (act === 'unarchive') row.archivedAt = null;
      else Object.assign(row, body);
      return { ...row, usageCount: this.uses(row.id) };
    };
    if (list === 'skills' && sub === 'topics') {
      if (method === 'GET') return this.counted(this.topics.filter((t) => t.skillId === id), (t) => this.uses(t.id), archived);
      return change(this.topics, topicId, topicAct, { skillId: id, isPending: true });
    }
    if (list === 'skills' || list === 'intentions') {
      if (method === 'GET') return this.counted(this[list], (r) => this.uses(r.id), archived);
      return change(this[list], id, sub, {});
    }
    const rows = this.lists[list as ListName];
    if (!rows) return undefined;
    if (method === 'GET') return this.counted(rows, (r) => this.uses(r.id), archived);
    return change(rows, id, sub, { isDefault: false, userId: this.user.id, isActive: true, ...(list === 'other-prayer-types' ? { requiresRakahCount: false } : null), ...(list === 'dhikr-types' ? { arabicText: null } : null) });
  }

  adapter: AxiosAdapter = async (config) => {
    const method = String(config.method ?? 'get').toUpperCase();
    const url = String(config.url ?? '');
    // A short, believable wait, so pressed and saving states can be seen
    await new Promise((r) => setTimeout(r, 90));
    if (url === '/health') return reply(config, 200, { status: 'ok' });
    if (url === '/health/db') return reply(config, 200, { status: 'ok', database: 'connected' });
    const route = matchRoute(method, url);
    const q = Object.fromEntries(Object.entries((config.params ?? {}) as Row).map(([k, v]) => [k, v == null ? undefined : String(v)]));
    const body = (typeof config.data === 'string' && config.data ? JSON.parse(config.data) : (config.data ?? {})) as Row;
    const data = route ? this.answer(method, route, url, q, body) : undefined;
    if (data === undefined) {
      const res = reply(config, 404, { success: false, error: { code: 'NOT_FOUND', message: 'Not found' } });
      throw new AxiosError('Request failed with status code 404', AxiosError.ERR_BAD_REQUEST, config, undefined, res);
    }
    if (data === null && method === 'DELETE') return reply(config, 204, null);
    // A copy, as an answer over the wire is
    return reply(config, method === 'POST' ? 201 : 200, { success: true, data: data === null ? null : JSON.parse(JSON.stringify(data)) });
  };
}

function reply(config: InternalAxiosRequestConfig, status: number, data: unknown): AxiosResponse {
  return { status, statusText: '', data, headers: { 'content-type': 'application/json' }, config } as AxiosResponse;
}
