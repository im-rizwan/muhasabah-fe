import type { AxiosAdapter } from 'axios';
import type { User } from '@/api/types';
import { creditOf } from '@/ledger/credit';
import { BUILT_IN, surah, type ListName } from '@/ledger/catalogue';
import { Ledger, MemoryShelf, type EntryOf, type RowKey } from '@/ledger/ledger';
import type { HabitRecord, OwnThing, PlanSize, RoutineSpan } from '@/ledger/record';
import { localServer, type Answered, type Asked } from '@/ledger/server';
import { delivered, localAdapter, askedOf } from '@/ledger/server/adapter';

/**
 * The made-up accounts of the test copy and the phone preview builds: a
 * believable history, held in memory, where every write really happens (a
 * prayer logged stays logged, a new skill opens). The answers come from the
 * app's own server (ledger/server), so what is looked at here is what the app
 * does; only the entries are invented. Signing in and sessions are played.
 * Never part of a real build.
 *
 * - rich: ten weeks of use, an ordinary busy day
 * - long: the longest names, titles, notes and numbers the API accepts, in quantity
 * - fresh: joined today, nothing logged
 * - returning: a full autumn, then nothing for the last few days
 * - years: rich, and more than two years of it, for the past years in Rhythm
 * - week: joined a few days ago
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
const midnight = (day: string) => Date.parse(`${day}T00:00:00.000Z`);
const addDays = (day: string, n: number) => new Date(midnight(day) + n * DAY_MS).toISOString().slice(0, 10);
const weekday = (day: string) => new Date(midnight(day)).getUTCDay();

/** The same "random" numbers every time, so two screenshots of one page match. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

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

const FIVE = ['FAJR', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA'] as const;
const ALL = [0, 1, 2, 3, 4, 5, 6];
const TIMES = { fajr: '05:38', sunrise: '06:55', zuhr: '12:33', asr: '15:42', maghrib: '18:04', isha: '19:32' };

/** An id shaped like the real ones, the same every time. */
const made = (prefix: string, n: number) => `cdemo${prefix}${String(n).padStart(8, '0')}`;

export class World {
  readonly ledger = new Ledger(new MemoryShelf());
  private readonly ask: (asked: Asked) => Promise<Answered>;
  readonly joined: string;
  private next = 1;

  constructor(
    readonly kind: WorldKind,
    readonly today: string,
    private readonly user: User,
  ) {
    this.joined = kind === 'fresh' ? today : addDays(today, -historyOf(kind));
    this.about();
    this.ownItems();
    if (kind !== 'fresh') this.fill();
    this.ask = localServer({ ledger: this.ledger, userId: user.id, account: () => this.account(), world: { zoneOf: () => 'Asia/Kolkata', times: () => TIMES } });
  }

  private account() {
    const { id, email, isEmailVerified, lastLoginAt, isActive, updatedAt } = this.user;
    return { id, email, isEmailVerified, lastLoginAt, isActive, createdAt: `${this.joined}T09:00:00.000Z`, updatedAt };
  }

  private about() {
    const u = this.user;
    const long = this.kind === 'long';
    const at = midnight(this.joined);
    this.ledger.about.set('me', {
      changed: at, name: long ? 'Abdurrahman Muhammad Al-Husseini ibn Yusuf' : u.displayName, age: u.age, born: u.birthDate?.slice(0, 10) ?? null, timeAhead: !!u.timeAhead,
      city: long ? 'Thiruvananthapuram' : u.city, country: long ? 'United Kingdom of Great Britain and Northern Ireland' : u.country, latitude: u.latitude, longitude: u.longitude, timezone: u.timezone, onboarded: u.isOnboarded,
      times: { id: 'cdemotimes', at, changed: at, automatic: true, method: 'KARACHI', asr: 'HANAFI', own: null, adjust: { fajr: 0, zuhr: 0, asr: 0, maghrib: 0, isha: 0 } },
    });
  }

  private readonly own: Record<string, string> = {};
  private ownItems() {
    if (this.kind !== 'long') return;
    const at = midnight(this.joined);
    for (const [list, names] of Object.entries(LONG_ITEMS) as [ListName, string[]][]) {
      const items = names.map((name) => ({ id: this.id('it'), name, at, changed: at, ...(list === 'other-prayer-types' ? { rakahs: true } : null) }));
      for (const item of items) this.ledger.setOwn(list, item);
      items.forEach((item, i) => (this.own[`${list}/${i}`] = item.id));
    }
  }

  private id(prefix: string) {
    return made(prefix, this.next++);
  }
  /** A built-in item by its name, or "own/0" for the person's first one. */
  private item(list: ListName, name: string): string {
    const own = this.own[name.replace('own', list)];
    return own ?? (BUILT_IN[list].find((r) => r.name === name) ?? BUILT_IN[list][0]!).id;
  }
  /** One entry, a minute after the one before it. */
  private put<K extends RowKey>(key: K, day: string, entry: Omit<EntryOf<K>, 'id' | 'at' | 'changed'>) {
    if (day < this.joined) return;
    const at = midnight(day) + this.next * 1000;
    this.ledger.write(key, day, { id: this.id('en'), at, changed: at, ...Object.fromEntries(Object.entries(entry).filter(([, v]) => v !== null && v !== undefined)) } as EntryOf<K>);
  }

  private fill() {
    const long = this.kind === 'long';
    const rnd = seeded(long ? 11 : 7);
    const skillNames = long
      ? ['Conversational Arabic for speaking with my grandparents and their neighbours', 'Photography', 'Woodworking with hand tools: joints, planes and finishing', 'TypeScript', 'Calligraphy in the Naskh and Thuluth scripts']
      : ['Arabic grammar', 'Photography', 'Swimming'];
    const topicNames = long
      ? ['Verb forms one to ten, with the weak verbs and their exceptions', 'Broken plurals', 'Reading unvowelled text aloud', 'Everyday greetings', 'Numbers and counted nouns', 'Letters of the alphabet']
      : ['Verb forms', 'Broken plurals', 'Everyday greetings', 'Numbers'];
    const began = midnight(this.joined);
    const topics = topicNames.map((name, i) => ({ id: made('to', i), name, pending: i < topicNames.length - 2, at: began + i, changed: began + i }));
    skillNames.forEach((name, i) => this.ledger.skills.set(made('sk', i), { id: made('sk', i), name, at: began + i, changed: began + i, topics: i === 0 ? topics : [] }));
    const intentionNames = long
      ? ['Be gentle at home, especially in the hour after work when I am tired and short with everyone', 'Pray Fajr in the masjid', 'Call my mother every other day and really listen instead of multitasking', 'Less phone after Isha']
      : ['Be gentle at home', 'Pray Fajr in the masjid', 'Less phone after Isha'];
    intentionNames.forEach((name, i) => this.ledger.intentions.set(made('in', i), { id: made('in', i), name, at: began + i, changed: began + i }));

    const last = this.kind === 'returning' ? 5 : 1;
    const history = historyOf(this.kind);
    this.routine(seeded(5), { long, days: history, quiet: this.kind === 'returning' });
    for (let back = history; back >= last; back--) {
      const day = addDays(this.today, -back);
      const wd = weekday(day);
      const energy = rnd();
      if (energy < 0.08) continue;
      FIVE.forEach((name, i) => {
        const r = rnd();
        if (r > 0.55 + energy * 0.45) return;
        const s = rnd();
        this.put('prayers', day, {
          name: name === 'ZUHR' && wd === 5 ? 'JUMMAH' : name,
          status: s < 0.72 ? 'PRAYED_ON_TIME' : s < 0.88 ? 'PRAYED_LATE' : s < 0.95 ? 'QADA' : 'MISSED',
          place: this.item('prayer-locations', i === 1 || rnd() < 0.3 ? (wd === 5 ? 'Masjid' : 'Work') : rnd() < 0.3 ? 'Masjid' : 'Home'),
          felt: rnd() < 0.5 ? 2 + Math.floor(rnd() * 4) : undefined,
        });
      });
      if (rnd() < 0.3) this.put('otherPrayers', day, { type: this.item('other-prayer-types', rnd() < 0.6 ? 'Witr' : 'Duha'), rakahs: rnd() < 0.6 ? 3 : 2 });
      if (rnd() < 0.55) {
        const s = surah(wd === 5 ? 18 : [2, 36, 67, 18, 12, 55][Math.floor(rnd() * 6)]!)!;
        this.put('quran', day, { surah: s.number, how: rnd() < 0.7 ? 'RECITATION' : 'MEMORIZATION', verses: 5 + Math.floor(rnd() * 25), juz: s.juzStart });
      }
      if (rnd() < 0.45) this.put('dhikr', day, { type: this.item('dhikr-types', rnd() < 0.5 ? 'Istighfar' : 'Subhanallah'), count: rnd() < 0.5 ? 100 : 33 });
      if ((wd === 1 || wd === 4) && rnd() < 0.4) this.put('fasting', day, { type: this.item('fasting-types', 'Monday or Thursday') });
      if (rnd() < 0.2) this.put('charity', day, { type: this.item('charity-types', rnd() < 0.5 ? 'Sadaqah' : 'Helping someone') });
      if (rnd() < 0.35) this.put('study', day, { subject: this.item('islamic-study-subjects', rnd() < 0.5 ? 'Seerah' : 'Hadith'), mode: this.item('study-modes', rnd() < 0.5 ? 'Book' : 'Podcast'), minutes: 15 + Math.floor(rnd() * 4) * 15 });
      if (rnd() < 0.18) this.put('skills', day, { skill: rnd() < 0.7 ? made('sk', 0) : made('sk', 1), topic: undefined, progress: Math.min(100, 25 * Math.round((HISTORY - Math.min(back, HISTORY)) / 22)) });
      if (rnd() < 0.55) this.sleep(day, 21.6 + rnd() * 2, 5 + rnd() * 1.4, 2 + Math.floor(rnd() * 4));
      if (rnd() < 0.4) this.put('movement', day, { activity: this.item('fitness-activities', rnd() < 0.6 ? 'Walking' : 'Running'), effort: 'LOW', quantity: 20 + Math.floor(rnd() * 5) * 10, unit: 'minutes' });
      if (rnd() < 0.25) this.put('food', day, { food: this.item('nutrition-foods', rnd() < 0.6 ? 'Dates' : 'Honey'), quantity: rnd() < 0.5 ? '3' : undefined });
      if (rnd() < 0.2) this.fitrah(day, ['Miswak']);
      if (rnd() < 0.35) this.task(day, ['Read with the children', 'Visit Uncle Yusuf', 'Return the library books', 'Fix the kitchen tap'][Math.floor(rnd() * 4)]!, 'COMPLETED');
    }
    // An intention being held is a day with something in it: nobody comes back to one
    if (this.kind !== 'returning') this.hold(addDays(this.today, -2), made('in', 0), addDays(this.today, -2), addDays(this.today, 4));
    this.hold(addDays(this.today, -20), made('in', 1), addDays(this.today, -20), addDays(this.today, -6));
    if (this.kind === 'returning') return;

    // Today, two o'clock: Fajr and what usually follows it, Dhuhr just come in
    const t = this.today;
    const note = 'Slept through the first alarm but made it before sunrise. The house was quiet and I stayed on the mat for a while afterwards, which I would like to do more often. Asked for patience with the children, and for my father’s health.';
    this.put('prayers', t, { name: 'FAJR', status: 'PRAYED_ON_TIME', place: long ? this.item('prayer-locations', 'own/0') : this.item('prayer-locations', 'Home'), felt: 4, notes: long ? note : undefined });
    this.put('quran', t, { surah: 18, how: 'RECITATION', verses: 10, juz: 15 });
    this.put('place', t, { surah: 18, verse: 10 });
    this.put('dhikr', t, { type: this.item('dhikr-types', 'Istighfar'), count: 100 });
    this.sleep(t, 22.5, 5.25, 4);
    this.task(t, long ? 'Ring the clinic about Abbu’s appointment, ask whether the results can be posted, and find out if the earlier slot on Thursday is still free' : 'Call my mother', 'NOT_STARTED', 'HIGH', made('in', 0));
    this.task(t, 'Read with the children', 'IN_PROGRESS', 'MEDIUM');
    this.task(t, 'Water the plants', 'COMPLETED', 'LOW');
    this.task(addDays(t, 1), 'Prepare for the halaqah', 'NOT_STARTED', 'MEDIUM');
    this.task(addDays(t, 2), 'Groceries for the weekend', 'NOT_STARTED', null);
    this.task(addDays(t, -1), 'Post the parcel to Hyderabad', 'NOT_STARTED', null);
    this.task(addDays(t, -10), 'Book the dentist', 'NOT_STARTED', null);
    this.task(addDays(t, 4), 'Buy a gift for Maryam', 'NOT_STARTED', null);
    this.listsOfTheirOwn(long);
    if (!long) return;
    this.put('otherPrayers', t, { type: this.item('other-prayer-types', 'own/0'), rakahs: 12, notes: note });
    this.put('otherPrayers', t, { type: this.item('other-prayer-types', 'Tahajjud'), rakahs: 8 });
    this.put('quran', t, { surah: 2, how: 'MEMORIZATION', verses: 286, juz: 1, notes: note });
    this.put('dhikr', t, { type: this.item('dhikr-types', 'own/0'), count: 100_000 });
    this.put('dhikr', t, { type: this.item('dhikr-types', 'own/1'), count: 12_345 });
    this.put('fasting', t, { type: this.item('fasting-types', 'own/0'), notes: note });
    this.put('charity', t, { type: this.item('charity-types', 'own/0'), notes: note });
    this.put('charity', t, { type: this.item('charity-types', 'A kind word') });
    this.put('study', t, { subject: this.item('islamic-study-subjects', 'own/0'), mode: this.item('study-modes', 'own/0'), minutes: 1_440, notes: note });
    this.put('skills', t, { skill: made('sk', 0), topic: made('to', 0), progress: 75, notes: note });
    this.put('movement', t, { activity: this.item('fitness-activities', 'own/0'), effort: 'HIGH', quantity: 1_000_000, unit: 'steps', notes: note });
    this.put('food', t, { food: this.item('nutrition-foods', 'own/0'), quantity: 'Two large bowls and a little more for the kids', notes: note });
    this.fitrah(t, ['Miswak', 'Clipping nails', 'Trimming the moustache', 'Oil and comb hair and beard before Jumu’ah']);
    this.hold(t, made('in', 2), t, null);
    for (let i = 0; i < 9; i++) this.task(t, ['Email the school', 'Pay the electricity bill before the reminder comes', 'Tidy the prayer corner', 'Book the plumber', 'Send the photographs from Eid to everyone who asked for them', 'Groceries', 'Iron clothes for Jumu’ah', 'Finish chapter four', 'Charge the torch'][i]!, i > 5 ? 'COMPLETED' : 'NOT_STARTED', i % 3 === 0 ? 'HIGH' : 'LOW');
  }

  /** Lists someone made: tablets, what they measure, how they feel, and du'as. */
  private listsOfTheirOwn(long: boolean) {
    const rnd = seeded(3);
    const began = midnight(this.joined);
    const from = addDays(this.today, -Math.min(40, historyOf(this.kind)));
    let n = 0;
    const list = (name: string, icon: string, place: string | undefined, things: (Pick<OwnThing, 'name' | 'kind'> & Partial<OwnThing>)[]) => {
      const id = made('ow', n);
      const items = things.map((t, order): OwnThing => ({ id: made('ot', n * 100 + order), at: began + order, changed: began + order, order, ...t }));
      this.ledger.owns.set(id, { id, at: began + n, changed: began + n, order: n, orderAt: began + n, name, icon, ...(place ? { place } : null), items });
      n += 1;
      return (at: number) => ({ list: id, item: items[at]!.id });
    };
    const daily = { days: ALL };
    const tablets = list(long ? 'What the clinic gave me in November' : 'Medicines', 'health', 'health', [
      { name: long ? 'The small white one that has to be taken with food in the morning' : 'Vitamin D', kind: 'DONE', when: daily },
      { name: 'The white tablet', kind: 'DONE', when: daily, perDay: 2 },
    ]);
    const sizes = list('Measurements', 'fitness', 'health', [
      { name: 'Weight', kind: 'AMOUNT', word: 'kg' },
      { name: 'Blood pressure', kind: 'AMOUNT', word: 'mmHg', pair: true },
    ]);
    const feel = list('How I feel', 'journal', undefined, [{ name: 'Headache', kind: 'DONE' }, { name: 'A line about today', kind: 'NOTE' }]);
    const duas = list(long ? 'Du’as I promised people I would make for them' : 'Du’as I’m making', 'dhikr', 'dhikr', [{ name: 'For my parents', kind: 'DONE', when: { days: [5] } }, { name: 'For Yusuf’s exams', kind: 'DONE' }]);
    let weight = 73.8;
    for (let day = from, i = 0; day < this.today; day = addDays(day, 1), i += 1) {
      if (rnd() < 0.85) this.put('own', day, { ...tablets(0), t: '08:10' });
      for (let k = 0; k < 2; k += 1) if (rnd() < 0.8) this.put('own', day, { ...tablets(1), t: k ? '21:05' : '13:20' });
      if (i % 4 === 1) {
        weight = Math.round((weight - 0.25 + rnd() * 0.3) * 10) / 10;
        this.put('own', day, { ...sizes(0), n: weight });
      }
      if (i % 9 === 2) this.put('own', day, { ...sizes(1), n: 118 + Math.floor(rnd() * 12), m: 76 + Math.floor(rnd() * 8) });
      if (rnd() < 0.12) this.put('own', day, { ...feel(0), t: '16:00' });
      if (i % 11 === 5) this.put('own', day, { ...feel(1), notes: ['Slept well, and the day felt long in a good way.', 'Tired after the journey.', 'A calm evening with the children.'][Math.floor(rnd() * 3)] });
      if (rnd() < 0.3) this.put('own', day, { ...duas(weekday(day) === 5 ? 0 : 1) });
    }
    this.put('own', this.today, { ...tablets(0), t: '08:10' });
    this.put('own', this.today, { ...tablets(1), t: '13:20' });
  }

  private sleep(day: string, bed: number, wake: number, quality: number) {
    // The account lives at UTC+5:30, as Pune does
    const at = (d: string, h: number) => new Date(midnight(d) + (h - 5.5) * 3_600_000).toISOString();
    this.put('sleep', day, { bed: at(addDays(day, -1), bed), up: at(day, wake), quality });
  }
  private fitrah(day: string, names: string[]) {
    this.put('fitrah', day, { practices: names.map((n) => this.item('fitrah-practices', n)) });
  }
  private task(day: string, title: string, status: string, priority?: string | null, intention?: string) {
    this.put('tasks', day, { title, status, priority: priority ?? undefined, intention });
  }

  private hold(day: string, intention: string, start: string, end: string | null) {
    if (day < this.joined) return;
    const id = this.id('ho');
    this.ledger.holds.set(id, { id, at: midnight(day), changed: midnight(day), intention, day, start, ...(end ? { end } : null) });
  }

  /** The routine and its goals. `quiet`: nothing in the last few days. */
  private routine(rnd: () => number, { long, days, quiet }: { long: boolean; days: number; quiet: boolean }) {
    const { today, ledger } = this;
    const step = (id: string, name: string, count: number, refId: string | null = null) => ({ id, name, count, refId });
    let order = 0;
    const seed = ({ kind, name, from, part = 'ANY', refId = null, spans, ...plan }: Partial<RoutineSpan> & Pick<HabitRecord, 'kind' | 'name'> & { from: number; part?: HabitRecord['part']; refId?: string | null; spans?: (first: RoutineSpan) => RoutineSpan[] }): HabitRecord => {
      const start = addDays(today, -from);
      const at = midnight(start) + 8 * 3_600_000;
      const first: RoutineSpan = { startDate: start, endDate: null, unit: 'TIMES', target: 1, days: ALL, prayers: [], steps: [], ...plan };
      const habit: HabitRecord = { id: this.id('ha'), kind, name, refId, part, order: order++, at, changed: at, spansAt: at, orderAt: at, spans: spans?.(first) ?? [first] };
      ledger.habits.set(habit.id, habit);
      return habit;
    };
    const tick = (habit: HabitRecord, day: string, amount: number, steps: string[] = []) => {
      const span = habit.spans.find((s) => s.startDate <= day && (s.endDate ?? '9') >= day) ?? habit.spans[habit.spans.length - 1]!;
      ledger.tick(habit.id, day, { amount, unit: span.unit, steps, changed: midnight(day) + this.next++ * 1000 }, 0);
    };
    const start = Math.min(days, 60);
    seed({ kind: 'PRAYERS', name: 'The five prayers', from: days, unit: 'PRAYERS', target: 5, prayers: [...FIVE] });
    const morning = seed({ kind: 'DHIKR', name: 'Morning adhkar', from: start, part: 'MORNING' });
    const more = addDays(today, -Math.min(days, 21));
    const quran = seed({
      kind: 'QURAN', name: long ? 'Quran, reading slowly with the translation after Fajr and before bed' : 'Quran', from: days, unit: 'PAGES', target: 1,
      spans: (first) => (first.startDate < more ? [{ ...first, endDate: addDays(more, -1) }, { ...first, startDate: more, target: 2 }] : [{ ...first, target: 2 }]),
    });
    const forgive = seed({ kind: 'DHIKR', name: 'Istighfar', from: Math.min(days, 40), unit: 'COUNT', target: 300, refId: this.item('dhikr-types', 'Istighfar') });
    const learn = seed({ kind: 'STUDY', name: 'Learn', from: Math.min(days, 35), unit: 'MINUTES', target: 15, days: [1, 2, 3, 4] });
    const evening = seed({ kind: 'DHIKR', name: long ? 'Everything I say before I sleep, in the order my grandmother taught me' : 'Before I sleep', from: Math.min(days, 30), part: 'EVENING', unit: 'STEPS', target: 4, steps: [step('a', 'Ayat al-Kursi', 1), step('b', 'Subhanallah', 33), step('c', 'Alhamdulillah', 33), step('d', 'Allahu Akbar', 34)] });
    seed({ kind: 'FASTING', name: 'Fast', from: Math.min(days, 50), days: [1, 4] });
    const water = seed({ kind: 'CUSTOM', name: 'No phone before Fajr', from: Math.min(days, 25), part: 'MORNING' });
    // Three times a week, a skill, and glasses of water: a routine is more than worship
    const gym = seed({ kind: 'MOVEMENT', name: 'Gym', from: Math.min(days, 28), unit: 'MINUTES', target: 40, perWeek: 3 });
    const glasses = seed({ kind: 'FOOD', name: 'Drink water', from: Math.min(days, 28), unit: 'COUNT', word: 'glasses', target: 8 });
    const old = seed({ kind: 'MOVEMENT', name: 'Walk', from: start, unit: 'MINUTES', target: 20, spans: (first) => [{ ...first, endDate: addDays(today, -13) }] });
    if (long) {
      for (const name of ['Call one relative I have not spoken to this month, starting with the eldest', 'Two pages of the book by my bed', 'Put something in the masjid box', 'Tidy for ten minutes']) seed({ kind: 'CUSTOM', name, from: Math.min(days, 20) });
    }

    for (let back = days; back >= (quiet ? 5 : 1); back--) {
      const day = addDays(today, -back);
      const on = (habit: HabitRecord) => creditOf(habit, day, undefined, undefined);
      if (on(morning)?.planned && rnd() < 0.8) tick(morning, day, 1);
      if (on(quran)?.planned && rnd() < 0.82) tick(quran, day, rnd() < 0.8 ? on(quran)!.target : 1);
      if (on(forgive)?.planned && rnd() < 0.6) tick(forgive, day, rnd() < 0.5 ? 300 : 120);
      if (on(learn)?.planned && rnd() < 0.7) tick(learn, day, rnd() < 0.7 ? 15 : 5);
      if (on(evening)?.planned && rnd() < 0.75) tick(evening, day, 0, rnd() < 0.8 ? ['a', 'b', 'c', 'd'] : ['a', 'b']);
      if (on(water)?.planned && rnd() < 0.45) tick(water, day, 1);
      if (on(old)?.planned && rnd() < 0.5) tick(old, day, 20);
      if (on(gym) && back % 3 !== 0 && rnd() < 0.6) tick(gym, day, 40);
      if (on(glasses)?.planned) tick(glasses, day, 5 + Math.floor(rnd() * 5));
    }
    if (!quiet) {
      tick(morning, today, 1);
      tick(quran, today, 1);
    }
    const goal = (g: Row) => {
      // Nothing from before a new account began
      if (g.start < this.joined) return;
      const id = this.id('go');
      const at = midnight(today) + 7 * 3_600_000 + this.next;
      ledger.goals.set(id, { id, at, changed: at, kind: 'KEEP', title: '', habit: null, unit: null, target: 1, start: today, end: null, ended: null, steps: [], ...g });
    };
    goal({ kind: 'KEEP', title: long ? 'Quran on most days of the month, even if it is only half a page on the hard ones' : 'Quran for a month', habit: quran.id, target: 24, start: addDays(today, -18), end: addDays(today, 11) });
    goal({ kind: 'REACH', title: '100 pages: Quran', habit: quran.id, unit: 'PAGES', target: 100, start: addDays(today, -40) });
    goal({
      kind: 'STEPS', title: 'Memorise Surah Al-Mulk', target: 5, start: addDays(today, -30),
      steps: ['The first ten verses', 'Up to verse 20', 'To the end', 'Without looking', 'In a prayer'].map((title, i) => ({ id: `s${i}`, title, doneOn: i < 2 ? addDays(today, -20 + i * 9) : null })),
    });
    goal({ kind: 'KEEP', title: long ? 'Everything I do for the body I was given, for as long as I am given it' : 'Look after my body for a month', habit: gym.id, also: [glasses.id], target: 20, start: addDays(today, -12), end: addDays(today, 17) });
    this.versions({ quran, learn, gym, morning }, long);
    goal({ kind: 'KEEP', title: 'Morning adhkar for two weeks', habit: morning.id, target: 11, start: addDays(today, -44), end: addDays(today, -31) });
  }

  /** Two routines on beside the main one, a week away that is over, and Ramadan, ready for when it comes. */
  private versions({ quran, learn, gym }: Record<string, HabitRecord>, long: boolean) {
    const { today, ledger } = this;
    const at = midnight(addDays(today, -20));
    const like = (habit: HabitRecord | undefined, plan: Partial<PlanSize> | null, only?: true) => {
      const { startDate: _start, endDate: _end, ...size } = habit!.spans[habit!.spans.length - 1]!;
      return { id: habit!.id, at, changed: at, plan: plan && { ...size, ...plan }, ...(only ? { only } : null) };
    };
    const start = addDays(today, -1);
    // Outside its version an empty span keeps the size, as the app itself writes it
    const once: RoutineSpan = { startDate: start, endDate: addDays(start, -1), unit: 'TIMES', target: 1, days: ALL, prayers: [], steps: [] };
    const tarawih: HabitRecord = { id: this.id('ha'), kind: 'OTHER_PRAYER', name: 'Tarawih', refId: null, part: 'EVENING', order: 90, at, changed: at, spansAt: at, orderAt: at, spans: [once] };
    ledger.habits.set(tarawih.id, tarawih);
    const ramadan = this.id('ve');
    ledger.versions.set(ramadan, { id: ramadan, at, changed: at, kind: 'RAMADAN', name: long ? 'Ramadan with the whole family staying' : 'Ramadan', items: [like(quran, { target: 20 }), like(learn, null), like(tarawih, {}, true)] });
    const travel = this.id('ve');
    ledger.versions.set(travel, { id: travel, at, changed: at, kind: 'TRAVEL', name: 'Travel', items: [like(quran, { target: 1 }), like(gym, null)] });
    const other = (name: string, habits: (Pick<HabitRecord, 'kind' | 'name' | 'part'> & Partial<PlanSize>)[], n: number) => {
      const items = habits.map(({ kind, name: called, part, ...size }, i) => {
        const habit: HabitRecord = { id: this.id('ha'), kind, name: called, refId: null, part, order: 91 + n * 10 + i, at, changed: at, spansAt: at, orderAt: at, spans: [{ ...once, ...size }] };
        ledger.habits.set(habit.id, habit);
        return like(habit, {}, true);
      });
      const id = this.id('ve');
      ledger.versions.set(id, { id, at: at + n, changed: at, kind: 'OWN', name, items });
      return id;
    };
    const skin = other(long ? 'Skin care, as the doctor wrote it down' : 'Skin care', [{ kind: 'CUSTOM', name: 'Sunscreen', part: 'MORNING' }, { kind: 'CUSTOM', name: 'Night cream', part: 'EVENING' }], 1);
    const night = other('Tahajjud', [{ kind: 'OTHER_PRAYER', name: 'Tahajjud', part: 'EVENING', unit: 'RAKAHS', target: 2 }, { kind: 'DHIKR', name: 'Istighfar before Fajr', part: 'MORNING', unit: 'COUNT', target: 100 }], 2);
    const begun = addDays(today, -6);
    const year = addDays(begun, 365);
    ledger.calendar.set('me', {
      switches: [
        ...(this.joined < addDays(today, -40) ? [{ id: this.id('sw'), at, changed: at, version: travel, start: addDays(today, -11), end: addDays(today, -7) }] : []),
        { id: this.id('sw'), at: at + 1, changed: at, version: skin, start: begun, end: year, open: year },
        { id: this.id('sw'), at: at + 2, changed: at, version: night, start: begun, end: addDays(today, 13) },
      ],
      excused: [],
      beside: [{ id: begun, at, changed: at, from: begun }],
    });
  }

  // ---- Signing in, which is only played ------------------------------------

  private async played(path: string, body: Row): Promise<unknown> {
    const user = async () => ((await this.ask({ method: 'GET', path: '/users/profile' })).body as Row).data;
    const tokens = { accessToken: 'access-demo', refreshToken: 'refresh-demo' };
    const stamp = `${this.today}T08:00:00.000Z`;
    switch (path) {
      case 'GET /auth/session':
        return user();
      case 'GET /auth/sessions':
        return [
          { id: 'se-1', deviceName: 'iPhone · iOS 26', appVersion: '1.0.0', userAgent: null, ipAddress: null, createdAt: stamp, lastUsedAt: stamp, current: true },
          { id: 'se-2', deviceName: 'Chrome on Windows', appVersion: null, userAgent: null, ipAddress: null, createdAt: stamp, lastUsedAt: `${addDays(this.today, -1)}T18:00:00.000Z`, current: false },
          ...(this.kind === 'long' ? [{ id: 'se-3', deviceName: 'Samsung Galaxy Tab S10 Ultra 5G · Android 16', appVersion: '1.0.0', userAgent: null, ipAddress: null, createdAt: stamp, lastUsedAt: `${addDays(this.today, -30)}T18:00:00.000Z`, current: false }] : []),
        ];
      case 'POST /auth/login':
      case 'POST /auth/verify-email':
      case 'POST /auth/reset-password':
      case 'PUT /auth/password':
        return { user: await user(), tokens };
      case 'POST /auth/refresh':
        return tokens;
      case 'POST /auth/register':
        return { email: body.email, message: 'Code sent' };
      case 'POST /auth/verify-reset-otp':
        return { resetToken: 'reset-demo', expiresInSeconds: 600 };
      case 'POST /auth/logout':
      case 'POST /auth/logout-all':
        return null;
      default:
        return path.startsWith('DELETE') ? null : { message: 'Done' };
    }
  }

  /** Without the wait. */
  direct: AxiosAdapter = (config) => this.answered(config);
  adapter: AxiosAdapter = async (config) => {
    // A short, believable wait, so pressed and saving states can be seen
    await new Promise((r) => setTimeout(r, 90));
    return this.answered(config);
  };
  private answered: AxiosAdapter = (config) =>
    localAdapter(this.ask, async (onward) => {
      const { method, path, body } = askedOf(onward);
      if (path === '/health') return delivered(onward, { status: 200, body: { status: 'ok' } });
      if (path === '/health/db') return delivered(onward, { status: 200, body: { status: 'ok', database: 'connected' } });
      const data = await this.played(`${method} ${path}`, (body ?? {}) as Row);
      return delivered(onward, data === null && method === 'DELETE' ? { status: 204, body: null } : { status: method === 'POST' ? 201 : 200, body: { success: true, data } });
    })(config);
}
