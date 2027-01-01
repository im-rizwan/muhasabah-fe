import type { Goal } from '@/api/routine';
import type { DailyPrayerName, FitnessUnit, PrayerStatusName, RoutineEntry, RoutineKind, RoutinePart, RoutineSpan, RoutineSpot, RoutineUnit, Sex, VersionKind } from '@/api/schemas';
import type { Day } from '@/features/shared/dates';
import type { Falls } from './falls';

/**
 * What this device keeps of a person's life, one record at a time: a record
 * for each day used, and one for each thing that isn't about a day (a habit, a
 * goal, a list). It is the readable form of what the server will only ever
 * hold locked (routines-goals/ENCRYPTION.md, "Records").
 *
 * - Things are named by their id. What an id is called lives in the lists, so a
 *   name changed today is right on last year's days too.
 * - An area with nothing in it is left out, so an ordinary day stays small.
 * - `at` is when an entry was made and `changed` when it last was, in ms.
 * - A field an app doesn't know is kept and written back as it was.
 */
export interface Entry {
  id: string;
  at: number;
  changed: number;
  notes?: string;
}

export interface PrayerEntry extends Entry {
  name: DailyPrayerName;
  status: PrayerStatusName;
  place?: string;
  /** How present it felt, 1 to 5. */
  felt?: number;
}
export interface OtherPrayerEntry extends Entry {
  type: string;
  rakahs?: number;
}
export interface QuranEntry extends Entry {
  surah: number;
  verses: number;
  /** RECITATION, REVISION … */
  how: string;
  juz?: number;
  /**
   * The first and last verse, when they are known: then `verses` is how many
   * that is. An app that doesn't know them can change `verses` alone, so they
   * hold only while the three agree (quran.ts, `spanOf`).
   */
  from?: number;
  to?: number;
}
/** Where someone was reading. It goes along with them: to the next verse, and to the next day. */
export interface PlaceEntry extends Entry {
  surah: number;
  verse: number;
}
/** A bookmarked verse, on the day it was marked. */
export interface MarkEntry extends Entry {
  surah: number;
  verse: number;
}
/** What someone wrote about a verse, in `notes`, on the day they first did. */
export interface VerseNoteEntry extends Entry {
  surah: number;
  verse: number;
}
export interface DhikrEntry extends Entry {
  type: string;
  count: number;
}
export interface TypedEntry extends Entry {
  type: string;
}
export interface StudyEntry extends Entry {
  subject: string;
  mode: string;
  minutes: number;
}
export interface SkillEntry extends Entry {
  skill: string;
  topic?: string;
  /** 0 to 100. */
  progress: number;
}
export interface MovementEntry extends Entry {
  activity: string;
  quantity: number;
  unit?: FitnessUnit;
  /** LOW, MEDIUM or HIGH. */
  effort?: string;
}
export interface FoodEntry extends Entry {
  food: string;
  quantity?: string;
}
export interface SleepEntry extends Entry {
  /** UTC date-times. */
  bed: string;
  up: string;
  quality?: number;
}
export interface FitrahEntry extends Entry {
  practices: string[];
}
export interface TaskEntry extends Entry {
  title: string;
  /** NOT_STARTED, IN_PROGRESS or COMPLETED. */
  status?: string;
  priority?: string;
  intention?: string;
}
/** Something logged in a list of the person's own. What it means is the item's to say (its `kind`). */
export interface OwnEntry extends Entry {
  list: string;
  item: string;
  /** A count or a measurement. */
  n?: number;
  /** The second number of two: 80 of 120/80. */
  m?: number;
  /** What time, "HH:MM". */
  t?: string;
}
/**
 * What was ticked for a habit, by the habit's id. `of`, `word` and `version`
 * say what the day asked then: how much, of what, and in which version. So it
 * stays done when another device had changed what the day asks (gifts.ts).
 */
export type Tick = Pick<RoutineEntry, 'amount' | 'unit' | 'steps'> & { of?: number; word?: string; version?: string; changed?: number };

export interface DayRecord {
  prayers?: PrayerEntry[];
  otherPrayers?: OtherPrayerEntry[];
  quran?: QuranEntry[];
  dhikr?: DhikrEntry[];
  fasting?: TypedEntry[];
  charity?: TypedEntry[];
  study?: StudyEntry[];
  skills?: SkillEntry[];
  movement?: MovementEntry[];
  food?: FoodEntry[];
  sleep?: SleepEntry[];
  fitrah?: FitrahEntry[];
  tasks?: TaskEntry[];
  own?: OwnEntry[];
  // Kept with the day, and nothing that was done on it: none of these counts for anything (ledger.ts, KEPT_KEYS)
  place?: PlaceEntry[];
  marks?: MarkEntry[];
  verseNotes?: VerseNoteEntry[];
  ticks?: Record<string, Tick>;
  /**
   * What the day asks of a habit, by the habit's id: settled when a version was
   * turned on, changed or ended after something was done on it
   * (server/steady.ts). `tick`: which tick was seen then, by its `changed`.
   */
  sizes?: Record<string, { plan: PlanSize; tick?: number; changed: number }>;
  /**
   * Entries taken off this day and when, in ms, by their id (`tick/<habit>` for
   * a tick). Another device may still have them: the later of the two wins (merge.ts).
   */
  gone?: Record<string, number>;
}

/** A row of one of the lists: what an id is called. */
export interface Named {
  id: string;
  name: string;
  isDefault: boolean;
}

/** A habit, as the counting needs it: its spans oldest first, never overlapping. */
export interface HabitPlan {
  id: string;
  kind: RoutineKind;
  name: string;
  refId: string | null;
  spans: RoutineSpan[];
}

export interface SkillPlan {
  id: string;
  name: string;
  archived: boolean;
  /** When it was added, in ms. */
  at: number;
  /** Topics still in use: whether each is still to learn. */
  topics: { pending: boolean }[];
}

export interface HoldPlan {
  id: string;
  intention: string;
  start: Day | null;
  end: Day | null;
  /** The day it was made. */
  day: Day;
}

// ── The rest of what is kept, one record each ────────────────────────────────

interface Dated {
  id: string;
  at: number;
  changed: number;
  /**
   * When the person deleted it. What is left stays, so another device doesn't
   * bring it back, and an entry made there meanwhile still has a name.
   */
  dropped?: number;
}
interface Archivable extends Dated {
  /** When it was put away; its entries keep its name. */
  archived?: number;
}

/** An item the person added to one of the lists. */
export interface OwnItem extends Archivable {
  name: string;
  /** Another prayer only: logged with its rakahs. */
  rakahs?: boolean;
}
export interface ListRecord {
  items: OwnItem[];
}
export type OwnKind = 'DONE' | 'COUNT' | 'AMOUNT' | 'TIME' | 'NOTE';
/** One thing in a list of the person's own. Its entries go by its id, so a new name or word is right on old days too. */
export interface OwnThing extends Archivable {
  name: string;
  /** What is kept of it. Settled once something is logged. */
  kind: OwnKind;
  /** What a count or a measurement is in: "glasses", "kg". */
  word?: string;
  /** A measurement of two numbers: 120/80. */
  pair?: true;
  /** The days it is for; none: whenever it happens. */
  when?: Falls;
  /** How often on such a day, when more than once. */
  perDay?: number;
  order: number;
}
/** A list of the person's own: a name, where it shows, and anything they like in it. */
export interface OwnListRecord extends Archivable {
  name: string;
  icon: string;
  /** The part of the app it also shows in ("health"); none: only under My lists. */
  place?: string;
  order: number;
  orderAt: number;
  items: OwnThing[];
}
export interface TopicRecord extends Archivable {
  name: string;
  /** Still to learn. */
  pending: boolean;
}
export interface SkillRecord extends Archivable {
  name: string;
  topics: TopicRecord[];
}
export interface IntentionRecord extends Archivable {
  name: string;
}
export interface HoldRecord extends Dated {
  intention: string;
  start?: Day;
  end?: Day;
  /** The day it was made. */
  day: Day;
  notes?: string;
}
/** A size and a place in the list have times of their own, so changing one on a phone and the name on another keeps both. */
export interface HabitRecord extends HabitPlan, Archivable {
  spansAt: number;
  part: RoutinePart;
  /** Whether it stands with their ibadah on Today, once the person said so. */
  ibadah?: boolean;
  order: number;
  orderAt: number;
  /** Where in the day the person put it; without one it goes by its part. Written together with `order`. */
  spot?: RoutineSpot;
  spotAt?: number;
}
export interface GoalRecord extends Dated {
  kind: Goal['kind'];
  title: string;
  habit: string | null;
  /** The others it is about, beside `habit`. */
  also?: string[];
  /** What its unit is called, when that is a word of the person's own. */
  word?: string;
  /** Of the days it stood still, those its last day was moved for already. */
  movedFor?: number;
  unit: RoutineUnit | null;
  target: number;
  start: Day;
  end: Day | null;
  /** The day the person let it go. */
  ended: Day | null;
  steps: Goal['steps'];
}
/** What is asked, without when. */
export type PlanSize = Omit<RoutineSpan, 'startDate' | 'endDate' | 'excused' | 'versionId' | 'ramadan'>;

/** What another routine says of one habit, by the habit's id. One it says nothing of has none (or one that was dropped). */
export interface VersionItem extends Dated {
  /** null: left out. Only on the days before they were on side by side (calendar.ts): now nothing takes from the main routine. */
  plan: PlanSize | null;
  /** It isn't in the main routine: asked only while this one is on, or another it is in too. */
  only?: true;
  /** The first day it said anything. */
  from?: Day;
  /** What it said on the days before it was changed, earliest first: up to and with `until`. No plan: as usual. */
  before?: { until: Day; plan?: PlanSize | null }[];
}
/**
 * A routine beside the main one: skin care, Tahajjud, Ramadan. It was a version
 * that took the main one's place for a while, and keeps that name here and in
 * what is saved, so that older apps go on reading it. They show one at a time.
 */
export interface VersionRecord extends Archivable {
  kind: VersionKind;
  name: string;
  items: VersionItem[];
  /** With `dropped`: the first day without it. */
  removed?: Day;
  /** With `dropped`: it was made on two devices, and is the other one now. */
  became?: string;
}
/** The days a routine is on, both included. Any number can be on the same day. */
export interface SwitchRow extends Dated {
  version: string;
  start: Day;
  end: Day;
  /** It goes on until it's turned off, for as long as this is the same day as `end` (calendar.ts, `isOpen`). */
  open?: Day;
}
/** From this day on the routines are on side by side, as far as one device knew. By that day, so none takes another's place. */
export interface BesideRow extends Dated {
  from: Day;
}
/** Days nothing is asked on. It never says why. */
export interface ExcusedRow extends Dated {
  start: Day;
  end: Day | null;
  /** Asked after some days whether they're still wanted, and they were: not asked again. */
  wanted?: true;
}
/**
 * A goal's last day, moved for the days it stood still. By the goal's id, and
 * here, not in the goal: a goal is hardly ever written, so whoever runs the
 * server could tell from its box when someone had been excused. This record is
 * written every day. It counts for as long as the goal still ends on `from`.
 */
export interface MovedRow extends Dated {
  from: Day;
  end: Day;
  /** How many days it was moved for, in all. */
  days: number;
}
export interface CalendarRecord {
  switches: SwitchRow[];
  excused: ExcusedRow[];
  moved?: MovedRow[];
  beside?: BesideRow[];
}

/**
 * How the person wants to be reminded, on all of their devices: one record.
 * What is in a choice is the app's to say (features/reminders), so a way of
 * reminding that a newer app adds is kept by an older one.
 */
export interface RemindersRecord {
  /** The level, quiet hours, the evening's time and so on: one thing together. */
  how?: { changed: number } & Record<string, unknown>;
  /** Those of one habit, or of one thing in a list, by its id. */
  things?: RemindRow[];
  phones?: PhoneRow[];
}
export interface RemindRow extends Dated {
  habit?: Record<string, unknown>;
  own?: Record<string, unknown>;
}
/** A phone that reminds them, or did. The id is made up there, and the name is only what kind it is. */
export interface PhoneRow extends Dated {
  name: string;
  on: boolean;
  /** About when it last made its reminders. */
  seen: Day;
}

/** About the person. The email and the account itself stay with the server. */
export interface ProfileRecord {
  changed: number;
  name: string | null;
  age: number | null;
  born: Day | null;
  sex?: Sex | null;
  timeAhead: boolean;
  city: string | null;
  country: string | null;
  latitude: number | null;
  longitude: number | null;
  timezone: string | null;
  onboarded: boolean;
  /** Null until prayer times are set up. */
  times: TimesRecord | null;
}
export interface TimesRecord {
  id: string;
  at: number;
  changed: number;
  /** How they are worked out, or null when the person typed their own. */
  method: string | null;
  /** Which Asr: 'STANDARD', 'HANAFI', or null until it was chosen. */
  asr: string | null;
  automatic: boolean;
  own: Record<PrayerKey, string> | null;
  /** Minutes added to each. */
  adjust: Record<PrayerKey, number>;
}
export type PrayerKey = 'fajr' | 'zuhr' | 'asr' | 'maghrib' | 'isha';

export type { RoutineKind, RoutineSpan, RoutineUnit };
