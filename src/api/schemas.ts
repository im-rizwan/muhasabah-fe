/**
 * Every response the app reads, as zod schemas. They are the single source
 * of the app's API types (`z.infer`), and they are held to the contract twice:
 *
 * - at compile time, against the backend's OpenAPI spec (`responses.ts`
 *   compares each with the spec's schema for its route: a field the spec
 *   renames, retypes or makes nullable breaks `npm run typecheck`);
 * - at run time, against what the backend really sends: in development and
 *   in every test (unit and e2e) the client checks each answer with these
 *   schemas and fails loudly on a mismatch (`validation.ts`).
 *
 * A field is optional here only where the backend may leave it out; unknown
 * extra fields are allowed (the backend may add some), so a schema lists what
 * the app reads, not everything the server sends.
 */
import { z } from 'zod';

// ---------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------

/** An ISO date-time in UTC, as Prisma serialises it: "2026-12-18T09:51:32.047Z". */
export const dateTime = z.iso.datetime();
/** A calendar day: "2026-12-18". */
export const day = z.iso.date();
/**
 * The day a log belongs to. Logs are stored as midnight UTC on their day, so
 * the API sends "2026-12-18T00:00:00.000Z" and the app reads the first 10
 * characters (`dayOf`). Anything else (a shifted time from a time-zone
 * conversion) would put the log on the wrong day, so it fails the check.
 */
export const logDay = z.string().regex(/^\d{4}-\d{2}-\d{2}(T00:00:00(\.000)?Z)?$/, 'a day: YYYY-MM-DD or midnight UTC');
/** A clock time, 24-hour: "05:32". */
export const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'a time: HH:MM');
const id = z.string().min(1);

/** Every /tracking list: one page of rows, newest first, 100 a page at most. */
export function paginated<T extends z.ZodType>(item: T) {
  return z.object({
    items: z.array(item),
    total: z.number().int().nonnegative(),
    page: z.number().int().positive(),
    totalPages: z.number().int().nonnegative(),
    limit: z.number().int().positive(),
  });
}
export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  totalPages: number;
  limit: number;
}

/** A write's answer with no body: 204, or `data: null` (sign-out). */
export const noData = z.null();

// ---------------------------------------------------------------------------
// Auth and users
// ---------------------------------------------------------------------------

export type Sex = 'MALE' | 'FEMALE';
export const user = z.object({
  id,
  email: z.string(),
  isEmailVerified: z.boolean(),
  displayName: z.string().nullable(),
  // No minimum here: an account saved before the 18+ rule may hold a lower age
  age: z.number().int().nullable(),
  // Both may be missing from an account kept on the device by an earlier version
  /** Midnight UTC of the date of birth, given only for the time ahead; null otherwise. */
  birthDate: dateTime.nullable().optional(),
  /** Asked once and never needed: which things are offered first. */
  sex: z.enum(['MALE', 'FEMALE']).nullable().optional(),
  /** The time ahead shows on Rhythm: off until the person turns it on. */
  timeAhead: z.boolean().optional(),
  city: z.string().nullable(),
  country: z.string().nullable(),
  isOnboarded: z.boolean(),
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  /** IANA zone worked out from the coordinates, e.g. "Asia/Kolkata". */
  timezone: z.string().nullable(),
  lastLoginAt: dateTime.nullable(),
  isActive: z.boolean(),
  createdAt: dateTime,
  updatedAt: dateTime,
});
export type User = z.infer<typeof user>;

export const authTokens = z.object({ accessToken: z.string().min(1), refreshToken: z.string().min(1) });
export type AuthTokens = z.infer<typeof authTokens>;

/**
 * The account as the server knows it. What a person says about themselves is
 * kept with their entries (ledger/keep.ts), so the server has none of it; the
 * test copy's answers still hold it.
 */
export const account = user.partial({ displayName: true, age: true, birthDate: true, timeAhead: true, city: true, country: true, isOnboarded: true, latitude: true, longitude: true, timezone: true });
export type AccountAnswer = z.infer<typeof account>;

/** Returned by sign-in, verify-email, reset-password and change password. */
export const authResponse = z.object({ user: account, tokens: authTokens });
export type AuthResponse = z.infer<typeof authResponse>;

export const messageResponse = z.object({ message: z.string() });
export type MessageResponse = z.infer<typeof messageResponse>;
/** Both wait 14 days when the device can't show that it has the key; then the day is here. */
export const deletionResponse = messageResponse.extend({ removalDue: z.string().optional() });
export const emailChangeResponse = messageResponse.extend({ changeDue: z.string().optional() });

export const registerResponse = z.object({ email: z.string(), message: z.string() });
export type RegisterResponse = z.infer<typeof registerResponse>;

export const resetTokenResponse = z.object({
  resetToken: z.string().min(1),
  /** 600: a confirmed code is good for 10 minutes. */
  expiresInSeconds: z.number().int().positive(),
});
export type ResetTokenResponse = z.infer<typeof resetTokenResponse>;

export const session = z.object({
  id,
  /** e.g. "iPhone · iOS 18", "Chrome on Windows", "Unknown device". */
  deviceName: z.string(),
  appVersion: z.string().nullable(),
  userAgent: z.string().nullable(),
  /** Returned by the API but never shown: the design shows no location. */
  ipAddress: z.string().nullable(),
  createdAt: dateTime,
  lastUsedAt: dateTime,
  current: z.boolean(),
});
export type Session = z.infer<typeof session>;

export const onboardingStatus = z.object({ isOnboarded: z.boolean() });
export type OnboardingStatus = z.infer<typeof onboardingStatus>;

export const country = z.object({ name: z.string(), code: z.string().length(2) });
export type Country = z.infer<typeof country>;

export const health = z.object({ status: z.string() });
/**
 * GET /health/db: the server reached its database. Its 503 (`{ status:
 * 'error', database: 'disconnected' }`, no error envelope) never reaches the
 * contract: the client reads it as a failed request (api/health.ts).
 */
export const healthDb = z.object({ status: z.string(), database: z.string() });

// ---------------------------------------------------------------------------
// Prayer times
// ---------------------------------------------------------------------------

export const calculationMode = z.enum(['AUTOMATIC', 'MANUAL']);
export type CalculationMode = z.infer<typeof calculationMode>;
export const calculationMethod = z.enum(['MWL', 'ISNA', 'EGYPT', 'MAKKAH', 'KARACHI', 'TEHRAN']);
export type CalculationMethod = z.infer<typeof calculationMethod>;
/** When Asr begins: the usual, earlier time, or the Hanafi one. */
export const asrMethod = z.enum(['STANDARD', 'HANAFI']);
export type AsrMethod = z.infer<typeof asrMethod>;

export const prayerTimesConfig = z.object({
  id,
  calculationMode,
  apiMethod: calculationMethod.nullable(),
  /** Null until it was chosen, which counts as the usual one. */
  asrMethod: asrMethod.nullable(),
  manualFajr: clockTime.nullable(),
  manualZuhr: clockTime.nullable(),
  manualAsr: clockTime.nullable(),
  manualMaghrib: clockTime.nullable(),
  manualIsha: clockTime.nullable(),
  fajrAdjustment: z.number().int(),
  zuhrAdjustment: z.number().int(),
  asrAdjustment: z.number().int(),
  maghribAdjustment: z.number().int(),
  ishaAdjustment: z.number().int(),
  /** When times were last worked out by the calculation service. */
  lastFetchedAt: dateTime.nullable(),
});
export type PrayerTimesConfig = z.infer<typeof prayerTimesConfig>;

/**
 * Times are "HH:MM", 24-hour, in the person's own time zone (api note 45),
 * already adjusted (note 46). `stale: true` when the calculation service was
 * down and these are the last cached times (note 48).
 */
export const todayPrayerTimes = z.object({
  /** The person's own day. */
  date: day,
  fajr: clockTime,
  zuhr: clockTime,
  asr: clockTime,
  maghrib: clockTime,
  isha: clockTime,
  sunrise: clockTime.nullable(),
  tomorrowFajr: clockTime.nullable(),
  /** The Dhuhr time on Fridays, null on other days. */
  jumuah: clockTime.nullable(),
  timezone: z.string().nullable(),
  stale: z.boolean(),
  source: z.enum(['API', 'MANUAL']),
});
export type TodayPrayerTimes = z.infer<typeof todayPrayerTimes>;

// ---------------------------------------------------------------------------
// Reference lists (fixed, seeded by the backend)
// ---------------------------------------------------------------------------

/** A fixed reference row: prayer statuses, Quran activity types, fitness intensities. */
export const referenceRow = z.object({
  id,
  /** API value, e.g. PRAYED_ON_TIME, RECITATION, LOW. */
  name: z.string(),
  label: z.string(),
  sortOrder: z.number().int(),
});
export type ReferenceRow = z.infer<typeof referenceRow>;

/** Seeded by the backend; ids are cuids, so the app matches on `name`. */
export const prayerStatusName = z.enum(['PRAYED_ON_TIME', 'PRAYED_LATE', 'QADA', 'MISSED']);
export type PrayerStatusName = z.infer<typeof prayerStatusName>;

export const prayerStatusRef = z.object({
  id,
  name: prayerStatusName,
  label: z.string().optional(),
  sortOrder: z.number().int().optional(),
});
export type PrayerStatusRef = z.infer<typeof prayerStatusRef>;

export const surah = z.object({
  number: z.number().int().min(1).max(114),
  name: z.string(),
  arabicName: z.string(),
  meaning: z.string(),
  verseCount: z.number().int().positive(),
  juzStart: z.number().int().min(1).max(30),
  juzEnd: z.number().int().min(1).max(30),
});
export type Surah = z.infer<typeof surah>;

// ---------------------------------------------------------------------------
// The person's lists (customization)
// ---------------------------------------------------------------------------

/** A row of one of the person's lists (built-ins and their own). */
export const listItem = z.object({
  id,
  name: z.string(),
  isDefault: z.boolean(),
  userId: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
  /** Set when archived: hidden from pickers, kept on old logs. */
  archivedAt: dateTime.nullable().optional(),
  /** How many of the person's logs use it (lists only). */
  usageCount: z.number().int().nonnegative().optional(),
});
export type ListItem = z.infer<typeof listItem>;

export const prayerLocation = z.object({
  id,
  name: z.string(),
  isDefault: z.boolean().optional(),
  userId: z.string().nullable().optional(),
  usageCount: z.number().int().nonnegative().optional(),
  /** Set when the person archived it (left out of the list unless includeArchived). */
  archivedAt: dateTime.nullable().optional(),
});
export type PrayerLocation = z.infer<typeof prayerLocation>;

export const otherPrayerType = listItem.extend({ requiresRakahCount: z.boolean() });
export type OtherPrayerType = z.infer<typeof otherPrayerType>;

export const dhikrType = listItem.extend({
  /** Arabic shown on the counter, from the API; null for items people add. */
  arabicText: z.string().nullable().optional(),
});
export type DhikrType = z.infer<typeof dhikrType>;

/** A skill: no built-ins, only what the person adds. */
export const skill = z.object({
  id,
  name: z.string(),
  archivedAt: dateTime.nullable().optional(),
  usageCount: z.number().int().nonnegative().optional(),
});
export type Skill = z.infer<typeof skill>;

export const skillTopic = z.object({
  id,
  skillId: id,
  name: z.string(),
  /** true: To learn; false: Covered. */
  isPending: z.boolean(),
  archivedAt: dateTime.nullable().optional(),
  usageCount: z.number().int().nonnegative().optional(),
});
export type SkillTopic = z.infer<typeof skillTopic>;

/** An intention (niyyah) in the person's own words: no built-ins. Lists count the tasks and holds that use it. */
export const intention = z.object({
  id,
  name: z.string(),
  /** Set when archived: left out of the pickers, kept on its tasks and holds. */
  archivedAt: dateTime.nullable().optional(),
  usageCount: z.number().int().nonnegative().optional(),
});
export type Intention = z.infer<typeof intention>;

// ---------------------------------------------------------------------------
// Tracking logs (each list's GET shape, also what its POST and PUT answer)
// ---------------------------------------------------------------------------

const notes = z.string().nullable().optional();

/** The API's names. Dhuhr is ZUHR; Jumu'ah (JUMMAH) and Zuhr share one slot on a Friday. */
export const dailyPrayerName = z.enum(['FAJR', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA', 'JUMMAH']);
export type DailyPrayerName = z.infer<typeof dailyPrayerName>;

export const dailyPrayerLog = z.object({
  id,
  prayerName: dailyPrayerName,
  prayerStatusId: id,
  prayerStatus: prayerStatusRef.pick({ id: true, name: true }).nullable().optional(),
  prayerLocationId: z.string().nullable().optional(),
  prayerLocation: prayerLocation.pick({ id: true, name: true, isDefault: true }).nullable().optional(),
  khushuRating: z.number().int().min(1).max(5).nullable().optional(),
  date: logDay,
  notes,
});
export type DailyPrayerLog = z.infer<typeof dailyPrayerLog>;

export const otherPrayerLog = z.object({
  id,
  otherPrayerTypeId: id,
  otherPrayerType: otherPrayerType.optional(),
  rakahs: z.number().int().nullable(),
  date: logDay,
  notes,
});
export type OtherPrayerLog = z.infer<typeof otherPrayerLog>;

export const quranLog = z.object({
  id,
  surahNumber: z.number().int().min(1).max(114),
  /** Filled by the server from surahNumber. */
  surahName: z.string(),
  quranActivityTypeId: id,
  quranActivityType: referenceRow.optional(),
  versesCount: z.number().int().positive(),
  /** Which verses, when that is known. */
  fromVerse: z.number().int().nullable().optional(),
  toVerse: z.number().int().nullable().optional(),
  juzzNumber: z.number().int().nullable(),
  date: logDay,
  notes,
});
export type QuranLog = z.infer<typeof quranLog>;

const verseAt = { surah: z.number().int().min(1).max(114), verse: z.number().int().min(1).max(286) };
/** Where someone was reading: `id` goes along with one reading, however far it gets. */
export const quranPlace = z.object({ id, ...verseAt, date: day, changed: z.number() });
export type QuranPlace = z.infer<typeof quranPlace>;
/** What a person keeps in the Quran beside what they log. Newest first, all of it. */
export const quranKept = z.object({
  /** Where they stopped, and where they were before. */
  places: z.array(quranPlace),
  marks: z.array(z.object({ ...verseAt, date: day, at: z.number() })),
  notes: z.array(z.object({ ...verseAt, date: day, at: z.number(), text: z.string() })),
});
export type QuranKept = z.infer<typeof quranKept>;

export const dhikrLog = z.object({
  id,
  dhikrTypeId: id,
  dhikrType: dhikrType.optional(),
  count: z.number().int().positive(),
  date: logDay,
  notes,
});
export type DhikrLog = z.infer<typeof dhikrLog>;

export const fastingLog = z.object({ id, fastingTypeId: id, fastingType: listItem.optional(), date: logDay, notes });
export type FastingLog = z.infer<typeof fastingLog>;

export const charityLog = z.object({ id, charityTypeId: id, charityType: listItem.optional(), date: logDay, notes });
export type CharityLog = z.infer<typeof charityLog>;

export const studyLog = z.object({
  id,
  subjectId: id,
  subject: listItem.optional(),
  studyModeId: id,
  studyMode: listItem.optional(),
  durationMins: z.number().int().positive(),
  date: logDay,
  notes,
});
export type StudyLog = z.infer<typeof studyLog>;

export const skillProgressLog = z.object({
  id,
  skillId: id,
  skill: skill.optional(),
  skillTopicId: z.string().nullable(),
  skillTopic: skillTopic.nullable().optional(),
  /** 0, 25, 50, 75 or 100 from the app; any 0 to 100 from the API. */
  progress: z.number().int().min(0).max(100),
  date: logDay,
  notes,
});
export type SkillProgressLog = z.infer<typeof skillProgressLog>;

export const sleepLog = z.object({
  id,
  /** UTC date-times ending in Z. */
  bedtime: dateTime,
  wakeupTime: dateTime,
  sleepQuality: z.number().int().nullable(),
  /** The day they woke up. */
  date: logDay,
  notes,
});
export type SleepLog = z.infer<typeof sleepLog>;

/** Units the API accepts for an amount of movement. */
export const FITNESS_UNITS = ['minutes', 'km', 'laps', 'steps', 'reps'] as const;
export const fitnessUnit = z.enum(FITNESS_UNITS);
export type FitnessUnit = z.infer<typeof fitnessUnit>;

export const fitnessLog = z.object({
  id,
  fitnessActivityId: id,
  fitnessActivity: listItem.optional(),
  fitnessIntensityId: z.string().nullable(),
  fitnessIntensity: referenceRow.nullable().optional(),
  quantity: z.number().int().positive(),
  quantityUnit: fitnessUnit.nullable(),
  date: logDay,
  notes,
});
export type FitnessLog = z.infer<typeof fitnessLog>;

export const nutritionLog = z.object({
  id,
  nutritionFoodId: id,
  nutritionFood: listItem.optional(),
  /** Free text, up to 50 characters. */
  quantity: z.string().nullable(),
  date: logDay,
  notes,
});
export type NutritionLog = z.infer<typeof nutritionLog>;

export const fitrahLog = z.object({
  id,
  practices: z.array(z.object({ practiceId: z.string().optional(), practice: listItem })),
  date: logDay,
  notes,
});
export type FitrahLog = z.infer<typeof fitrahLog>;

/** Holding an intention for a range of days (an IntentionLog). */
export const intentionHold = z.object({
  id,
  intentionId: id,
  intention: intention.nullable().optional(),
  /** The first day held; null: only its log date. */
  startDate: logDay.nullable(),
  /** The last day held; null with a startDate: until it's changed. */
  endDate: logDay.nullable(),
  /** The day the hold was made. */
  date: logDay,
  notes,
});
export type IntentionHold = z.infer<typeof intentionHold>;

/** Something to do on a day (a year back to a year ahead), linked to an intention or not. */
export const task = z.object({
  id,
  title: z.string(),
  date: logDay,
  intentionId: id.nullable(),
  intention: intention.nullable().optional(),
  /** Reference rows (GET /reference/task-priorities, /reference/task-statuses): LOW, MEDIUM, HIGH; NOT_STARTED, IN_PROGRESS, COMPLETED. */
  taskPriorityId: id.nullable(),
  taskPriority: referenceRow.nullable().optional(),
  taskStatusId: id.nullable(),
  taskStatus: referenceRow.nullable().optional(),
  notes,
});
export type Task = z.infer<typeof task>;

// ---------------------------------------------------------------------------
// Routine and goals
// ---------------------------------------------------------------------------

export const routineKind = z.enum(['PRAYERS', 'QURAN', 'DHIKR', 'OTHER_PRAYER', 'FASTING', 'CHARITY', 'STUDY', 'MOVEMENT', 'SLEEP', 'FOOD', 'SKILL', 'CARE', 'CUSTOM']);
export type RoutineKind = z.infer<typeof routineKind>;
export const routineUnit = z.enum(['PRAYERS', 'VERSES', 'PAGES', 'MINUTES', 'COUNT', 'RAKAHS', 'STEPS', 'TIMES', 'KM', 'LAPS', 'REPS', 'WALKED']);
export type RoutineUnit = z.infer<typeof routineUnit>;
export const routinePart = z.enum(['MORNING', 'DAY', 'EVENING', 'ANY']);
export type RoutinePart = z.infer<typeof routinePart>;
/** Where a thing stands in the day once it was put there: before Fajr, or after which of the five prayers. */
export const routineSpot = z.enum(['START', 'FAJR', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA']);
export type RoutineSpot = z.infer<typeof routineSpot>;
const fivePrayer = z.enum(['FAJR', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA']);
export type FivePrayer = z.infer<typeof fivePrayer>;

/** One line of a list of adhkar. Its id is made on the device; refId is the dhikr type it stands for, if any. */
export const routineStep = z.object({ id, name: z.string(), count: z.number().int().positive(), refId: id.nullable() });
export type RoutineStep = z.infer<typeof routineStep>;

/** What an item asks for between two days, both included; endDate null: still going. */
export const routineSpan = z.object({
  startDate: day,
  endDate: day.nullable(),
  unit: routineUnit,
  target: z.number().int().positive(),
  /** Days of the week it falls on, 0 (Sunday) to 6. */
  days: z.array(z.number().int().min(0).max(6)),
  prayers: z.array(fivePrayer),
  steps: z.array(routineStep),
  /** So many times a week, on whichever days; `days` is then every day. */
  perWeek: z.number().int().min(1).max(6).optional(),
  /** What a count is called: "glasses". */
  word: z.string().optional(),
  /** Every so many days, counted from a day; `days` is then every day. */
  every: z.object({ days: z.number().int().min(2), from: day }).optional(),
  /** Dates in the Islamic or the calendar month. */
  month: z.object({ of: z.enum(['ISLAMIC', 'CALENDAR']), on: z.array(z.number().int().min(1).max(31)) }).optional(),
  /** An excused day: it can be done, and nothing is asked. */
  excused: z.literal(true).optional(),
  /** The other routine this comes from; the main one has none. */
  versionId: id.optional(),
  /** A fast while the person's own Ramadan is on: asked for also where the calendar already has Eid. */
  ramadan: z.literal(true).optional(),
});
export type RoutineSpan = z.infer<typeof routineSpan>;

export const routineItem = z.object({
  id,
  kind: routineKind,
  name: z.string(),
  /** The list item it stands for (a dhikr type, a kind of fast …); null: any. */
  refId: id.nullable(),
  part: routinePart,
  /** The person put it there (features/routine/order.ts); without one it goes by its part of the day. */
  spot: routineSpot.optional(),
  sortOrder: z.number().int(),
  archivedAt: dateTime.nullable(),
  createdAt: dateTime,
  /** What it asks for day by day, oldest first, with the other routines and the excused days worked in; they never overlap. */
  spans: z.array(routineSpan),
  /** The size it has in the main routine, or had when it was paused or taken out (then with a last day). */
  usual: routineSpan.optional(),
  /** It isn't in the main routine: it is in this one, and maybe in more (`RoutineVersion.items`, `only`). */
  onlyIn: id.optional(),
  /** The person said whether it stands with their ibadah on Today; without it, the app goes by what it is (features/routine/ibadah.ts). */
  ibadah: z.boolean().optional(),
});
export type RoutineItem = z.infer<typeof routineItem>;

/** What was ticked for an item on a day, on top of what was logged elsewhere. */
export const routineEntry = z.object({ itemId: id, date: day, amount: z.number().int().nonnegative(), unit: routineUnit, steps: z.array(z.string()) });
export type RoutineEntry = z.infer<typeof routineEntry>;

export const goalKind = z.enum(['KEEP', 'REACH', 'STEPS']);
export type GoalKind = z.infer<typeof goalKind>;
export const goalStep = z.object({ id, title: z.string(), doneOn: day.nullable() });
export type GoalStep = z.infer<typeof goalStep>;

export const versionKind = z.enum(['RAMADAN', 'TRAVEL', 'HARD', 'OWN']);
export type VersionKind = z.infer<typeof versionKind>;
const planOfVersion = routineSpan.omit({ startDate: true, endDate: true, excused: true, versionId: true, ramadan: true });
/** A routine beside the main one, with what is in it. */
export const routineVersion = z.object({
  id,
  kind: versionKind,
  name: z.string(),
  createdAt: dateTime,
  /** `only`: it isn't in the main routine. Without it, it is there too, and this is what it asks for here. `plan` null: left out, which counted only before they were on side by side. */
  items: z.array(z.object({ itemId: id, plan: planOfVersion.nullable(), only: z.boolean() })),
});
export type RoutineVersion = z.infer<typeof routineVersion>;
/** From when to when a routine is on beside the main one; no end: until it's turned off. The one turned on last is first. */
export const routineSwitch = z.object({ id, versionId: id, startDate: day, endDate: day.nullable() });
export type RoutineSwitch = z.infer<typeof routineSwitch>;
/** `wanted`: asked after some days whether they're still wanted, and they were. */
export const excusedDays = z.object({ id, startDate: day, endDate: day.nullable(), wanted: z.boolean() });
export type ExcusedDays = z.infer<typeof excusedDays>;
export const routineCalendar = z.object({ versions: z.array(routineVersion), switches: z.array(routineSwitch), excused: z.array(excusedDays), /** The first day on which any number of them can be on; before it, the one turned on last was. */ beside: day.nullable().optional(), /** Of what was just added. */ id: id.optional() });
export type RoutineCalendar = z.infer<typeof routineCalendar>;

/** Something to aim for. value, reachedOn and the milestones are worked out by the server from what was logged. */
export const goal = z.object({
  id,
  kind: goalKind,
  title: z.string(),
  itemId: id.nullable(),
  /** All it is about, when that is more than one. */
  itemIds: z.array(id).optional(),
  unit: routineUnit.nullable(),
  /** What its unit is called, when that is a word of the person's own. */
  word: z.string().optional(),
  target: z.number().int().positive(),
  startDate: day,
  endDate: day.nullable(),
  endedOn: day.nullable(),
  steps: z.array(goalStep),
  createdAt: dateTime,
  value: z.number().int().nonnegative(),
  reachedOn: day.nullable(),
  milestones: z.array(z.object({ at: z.number().int().positive(), title: z.string().nullable(), reachedOn: day.nullable() })),
  /** Days it stood still: everything it is about was left out of a version, or excused. */
  pausedDays: z.number().int().nonnegative().optional(),
});
export type Goal = z.infer<typeof goal>;

// ---------------------------------------------------------------------------
// Lists of the person's own
// ---------------------------------------------------------------------------

/** What is kept of a thing: that it was done, how many, a measurement, a time, or a few words. */
export const ownKind = z.enum(['DONE', 'COUNT', 'AMOUNT', 'TIME', 'NOTE']);
export type OwnKind = z.infer<typeof ownKind>;
const falls = z.object({
  days: z.array(z.number().int().min(0).max(6)),
  every: z.object({ days: z.number().int().min(2), from: day }).optional(),
  month: z.object({ of: z.enum(['ISLAMIC', 'CALENDAR']), on: z.array(z.number().int()) }).optional(),
});
export const ownEntry = z.object({
  id,
  listId: id,
  itemId: id,
  date: day,
  createdAt: dateTime,
  /** A count or a measurement; `m` is the second of two (120/80). */
  n: z.number().nullable(),
  m: z.number().nullable(),
  /** "HH:MM" */
  t: z.string().nullable(),
  notes: z.string().nullable(),
});
export type OwnEntry = z.infer<typeof ownEntry>;
export const ownItem = z.object({
  id,
  name: z.string(),
  kind: ownKind,
  word: z.string().nullable(),
  pair: z.boolean(),
  /** The days it is for; null: whenever it happens. */
  when: falls.nullable(),
  perDay: z.number().int().positive(),
  archivedAt: dateTime.nullable(),
  createdAt: dateTime,
  /** How often it was logged, and the newest of them. */
  uses: z.number().int().nonnegative(),
  last: ownEntry.nullable(),
});
export type OwnItem = z.infer<typeof ownItem>;
export const ownList = z.object({
  id,
  name: z.string(),
  icon: z.string(),
  place: z.string().nullable(),
  archivedAt: dateTime.nullable(),
  createdAt: dateTime,
  items: z.array(ownItem),
});
export type OwnList = z.infer<typeof ownList>;

// ---------------------------------------------------------------------------
// Reminders, as the person's devices share them
// ---------------------------------------------------------------------------

const chosen = z.record(z.string(), z.unknown());
const remindRow = z.object({ id, reminder: chosen });
export const sharedReminders = z.object({
  /** null: nobody has chosen anything yet. What is in it, and in each reminder, is for features/reminders to read. */
  how: chosen.nullable(),
  habits: z.array(remindRow),
  own: z.array(remindRow),
  phones: z.array(z.object({ id: z.string(), name: z.string(), on: z.boolean(), seen: day, changed: z.number() })),
});
export type SharedReminders = z.infer<typeof sharedReminders>;

// ---------------------------------------------------------------------------
// Day summaries (Today)
// ---------------------------------------------------------------------------

const named = z.object({ id, name: z.string() });

/**
 * GET /tracking/summary?date=: every log for one day from all 14 tracking
 * lists in one call (api note 55), each item in its own list's GET shape.
 * Only the fields Today reads are listed; the rest pass through.
 */
export const daySummary = z.object({
  date: day,
  dailyPrayers: z.array(dailyPrayerLog),
  otherPrayers: z.array(z.object({ id, rakahs: z.number().int().nullable().optional(), otherPrayerType: named.nullable().optional() })),
  quran: z.array(z.object({ id, surahName: z.string(), surahNumber: z.number().int(), versesCount: z.number().int(), fromVerse: z.number().int().nullable().optional(), toVerse: z.number().int().nullable().optional() })),
  dhikr: z.array(z.object({ id, count: z.number().int(), dhikrType: named.nullable().optional() })),
  fasting: z.array(z.object({ id, fastingType: named.nullable().optional() })),
  charity: z.array(z.object({ id, charityType: named.nullable().optional() })),
  islamicStudy: z.array(z.object({ id, durationMins: z.number().int(), subject: named.nullable().optional() })),
  skills: z.array(z.object({ id, skill: named.nullable().optional() })),
  fitness: z.array(z.object({ id, quantity: z.number().int(), quantityUnit: z.string().nullable().optional(), fitnessActivity: named.nullable().optional() })),
  nutrition: z.array(z.object({ id, nutritionFood: named.nullable().optional() })),
  sleep: z.array(z.object({ id, bedtime: dateTime, wakeupTime: dateTime })),
  fitrahPractices: z.array(z.object({ id, practices: z.array(z.object({ practice: named.nullable().optional() })).optional() })),
  tasks: z.array(z.object({ id, title: z.string() })),
  /** Holds whose range covers the day. */
  intentions: z.array(z.object({ id, intentionId: id, intention: named.nullable().optional() })),
  /** What was ticked in the routine. */
  routine: z.array(routineEntry).optional(),
  /** What was logged in lists of their own. */
  own: z.array(ownEntry).optional(),
  /** For what is asked so many times a week: on how many days of this one it was done before this day, and on how many it is asked. */
  weeks: z.array(z.object({ itemId: id, before: z.number().int().nonnegative(), of: z.number().int().nonnegative(), due: z.number().int().nonnegative().optional(), after: z.number().int().nonnegative().optional() })).optional(),
});
export type DaySummary = z.infer<typeof daySummary>;

export const daysSummary = z.object({
  startDate: day,
  endDate: day,
  days: z.array(z.object({ date: day, total: z.number().int().nonnegative(), counts: z.record(z.string(), z.number().int().nonnegative()) })),
});
export type DaysSummary = z.infer<typeof daysSummary>;

/** The earliest day with anything logged: how far back Rhythm can go. */
export const firstDay = z.object({ date: day.nullable() });

// ---------------------------------------------------------------------------
// Range insights (Rhythm)
// ---------------------------------------------------------------------------

/** The nine areas a Rhythm day can have, in the order the screens list them. */
export const insightArea = z.enum(['prayer', 'quran', 'dhikr', 'fasting', 'charity', 'study', 'skills', 'health', 'tasks']);
export type InsightArea = z.infer<typeof insightArea>;

const count = z.number().int().nonnegative();
const countOf = z.object({ id, name: z.string(), count });
const minutesOf = z.object({ id, name: z.string(), minutes: count });
const daysOf = z.object({ id, name: z.string(), isDefault: z.boolean(), days: count });

/**
 * GET /tracking/summary/insights?startDate&endDate (at most 366 days): what
 * the Rhythm calendars shade by and every total its reports show, in one
 * call. Only what was logged counts: a prayer logged as MISSED never does,
 * Jumu'ah fills the Zuhr slot, a task counts once it is done. `days` holds
 * only days with something counted, oldest first; lists are largest first.
 */
export const rangeInsights = z.object({
  startDate: day,
  endDate: day,
  days: z.array(
    z.object({
      date: day,
      areas: z.array(insightArea),
      /** How many of the five daily prayers were logged (0 to 5). */
      prayers: z.number().int().min(0).max(5),
      quranVerses: count,
      tasksDone: count,
      // Missing from a range kept on the device by an earlier version, like `routine` below
      /** What the routine asked for that day, and how much of it was kept. */
      routinePlanned: count.optional(),
      routineKept: count.optional(),
    }),
  ),
  prayers: z.object({
    logged: count,
    days: count,
    byPrayer: z.array(z.object({ name: z.enum(['FAJR', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA']), days: count })),
    byStatus: z.array(z.object({ name: z.string(), label: z.string(), count })),
    byLocation: z.array(z.object({ id, name: z.string(), isDefault: z.boolean(), count })),
    byRating: z.array(z.object({ rating: z.number().int().min(1).max(5), count })),
    other: z.array(z.object({ id, name: z.string(), isDefault: z.boolean(), count, days: count })),
  }),
  quran: z.object({
    verses: count,
    days: count,
    byActivity: z.array(z.object({ name: z.string(), label: z.string(), verses: count })),
    bySurah: z.array(z.object({ surahNumber: z.number().int(), surahName: z.string(), verses: count })),
  }),
  dhikr: z.object({ count, days: count, byType: z.array(countOf) }),
  fasting: z.object({ count, byType: z.array(countOf) }),
  charity: z.object({ count, byType: z.array(countOf) }),
  study: z.object({ minutes: count, sessions: count, days: count, bySubject: z.array(minutesOf) }),
  skills: z.array(
    z.object({
      id,
      name: z.string(),
      /** Archived: listed only for its entries in the range, and has no screen to open. False from a server that doesn't send it yet. */
      archived: z.boolean().default(false),
      /** The last entry before the range: where the skill stood as it began. */
      progressBefore: z.number().int().nullable(),
      firstProgress: z.number().int().nullable(),
      lastProgress: z.number().int().nullable(),
      entries: count,
      topicsCovered: count,
      topicsTotal: count,
    }),
  ),
  health: z.object({
    days: count,
    sleep: z.object({
      nights: count,
      /** The median night, in minutes. */
      typicalMinutes: count.nullable(),
      byQuality: z.array(z.object({ quality: z.number().int().min(1).max(5), nights: count })),
    }),
    movement: z.object({ minutes: count, days: count, byActivity: z.array(minutesOf) }),
    foods: z.array(daysOf),
    fitrah: z.array(daysOf),
  }),
  tasks: z.object({ done: count }),
  /** What was logged in lists of their own. It stands beside everything else and is in none of the numbers above. */
  own: z
    .array(
      z.object({
        id,
        name: z.string(),
        icon: z.string(),
        place: z.string().nullable(),
        archived: z.boolean(),
        items: z.array(
          z.object({
            id,
            name: z.string(),
            kind: ownKind,
            word: z.string().nullable(),
            pair: z.boolean(),
            /** The days it was logged, oldest first, and how often in all. */
            days: z.array(day),
            times: count,
            /** Of a count: all of it together. */
            total: z.number().nullable(),
            /** The last of each day: a measurement, or a time in minutes. */
            values: z.array(z.object({ date: day, n: z.number(), m: z.number().optional() })),
            /** The newest few words, newest first. */
            words: z.array(z.object({ date: day, text: z.string() })),
          }),
        ),
      }),
    )
    .optional(),
  /** What was kept beside what was chosen, for each routine item that fell in the range. */
  routine: z
    .object({
      planned: count,
      kept: count,
      items: z.array(
        z.object({
          id,
          name: z.string(),
          kind: routineKind,
          unit: routineUnit,
          word: z.string().optional(),
          planned: count,
          /** Planned days that reached their size. */
          kept: count,
          /** Everything done, in `unit`. */
          amount: count,
          keptDays: z.array(day),
          partDays: z.array(day),
          /** For what is asked so many times a week: the days it counted as asked. */
          askedDays: z.array(day).optional(),
        }),
      ),
    })
    .optional(),
  intentions: z.array(
    z.object({
      id,
      intentionId: id,
      name: z.string(),
      startDate: day.nullable(),
      endDate: day.nullable(),
      date: day,
      /** Tasks done in the range for this intention. */
      tasksDone: count,
    }),
  ),
});
export type RangeInsights = z.infer<typeof rangeInsights>;

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/** One invalid field of a 422 VALIDATION_ERROR. */
export const fieldError = z.object({ location: z.enum(['body', 'query', 'params']), path: z.string(), message: z.string() });
export type FieldError = z.infer<typeof fieldError>;

/**
 * `{ success: false, error: { code, message, details? } }`. A 422
 * VALIDATION_ERROR lists its fields in `details`; other errors may carry an
 * object (409 ITEM_IN_USE `{ usageCount, canArchive }`, 422 ITEM_ARCHIVED
 * `{ field, id }`, a taken name `{ archived, id }`).
 */
export const errorEnvelope = z.object({
  success: z.literal(false),
  error: z.union([
    z.object({ code: z.literal('VALIDATION_ERROR'), message: z.string(), details: z.array(fieldError) }),
    z.object({
      code: z
        .string()
        .min(1)
        .refine((code) => code !== 'VALIDATION_ERROR', 'a VALIDATION_ERROR lists its fields in details'),
      message: z.string(),
      details: z.record(z.string(), z.unknown()).optional(),
    }),
  ]),
});
