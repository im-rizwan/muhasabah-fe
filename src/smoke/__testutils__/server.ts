import { AxiosError, CanceledError, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import type { User } from '@/api/types';
import { matchRoute } from '@/api/validation';

/**
 * The fake API behind the smoke suite, plugged in at the axios adapter (as
 * src/store/__tests__/auth-boot.test.ts does), so every screen goes through
 * the real client, its wake and refresh handling and the response contract.
 *
 * - typical: a signed-in account with something logged in each area
 * - empty: a new account: nothing logged, no intentions, skills or tasks
 * - error: every call but /health answers our API's 500 envelope
 * - offline: no answer at all (a network error)
 * - waking: Render's proxy answers 502 with an HTML page while the server starts
 *
 * Every success answer here is checked against the response contract
 * (jest.setup.ts fails the test on a mismatch), so the data stays realistic.
 */
export type ServerMode = 'typical' | 'empty' | 'error' | 'offline' | 'waking';
/** Between tests: whatever a finished test left running is cancelled, so it changes nothing. */
type Mode = ServerMode | 'closed';

/** The day the suite runs on: Monday 14 December 2026 (TD-Today's design day). */
export const SMOKE_DAY = '2026-12-14';
const LOG_DAY = `${SMOKE_DAY}T00:00:00.000Z`;
const STAMP = '2026-12-14T08:00:00.000Z';

export const SMOKE_USER: User = {
  id: 'user-smoke',
  email: 'aisha@example.com',
  isEmailVerified: true,
  displayName: 'Aisha',
  age: 29,
  city: 'Pune',
  country: 'India',
  isOnboarded: true,
  latitude: 18.52,
  longitude: 73.86,
  timezone: 'Asia/Kolkata',
  lastLoginAt: STAMP,
  isActive: true,
  createdAt: '2026-10-01T09:00:00.000Z',
  updatedAt: STAMP,
};

/** Just confirmed their email: nothing about them yet (onboarding). */
export const SMOKE_NEW_USER: User = {
  ...SMOKE_USER,
  displayName: null,
  age: null,
  city: null,
  country: null,
  latitude: null,
  longitude: null,
  timezone: null,
  isOnboarded: false,
};

const page = <T>(items: T[]) => ({ items, total: items.length, page: 1, totalPages: items.length ? 1 : 0, limit: 100 });
const ref = (id: string, name: string, label: string, sortOrder: number) => ({ id, name, label, sortOrder });
const item = (id: string, name: string, isDefault = true, usageCount = 0) => ({ id, name, isDefault, userId: isDefault ? null : SMOKE_USER.id, isActive: true, archivedAt: null, usageCount });

const STATUSES = [
  { id: 'st-on', name: 'PRAYED_ON_TIME' as const, label: 'Prayed on time', sortOrder: 1 },
  { id: 'st-late', name: 'PRAYED_LATE' as const, label: 'Prayed late', sortOrder: 2 },
  { id: 'st-qada', name: 'QADA' as const, label: 'Qada', sortOrder: 3 },
  { id: 'st-missed', name: 'MISSED' as const, label: 'Missed', sortOrder: 4 },
];
const PLACES = [
  { id: 'pl-home', name: 'Home', isDefault: true, userId: null, usageCount: 3, archivedAt: null },
  { id: 'pl-masjid', name: 'Masjid', isDefault: true, userId: null, usageCount: 1, archivedAt: null },
  { id: 'pl-work', name: 'Work', isDefault: true, userId: null, usageCount: 0, archivedAt: null },
];
const QURAN_TYPES = [ref('qa-rec', 'RECITATION', 'Recitation', 1), ref('qa-mem', 'MEMORIZATION', 'Memorisation', 2), ref('qa-rev', 'REVISION', 'Revision', 3)];
const INTENSITIES = [ref('fi-low', 'LOW', 'Gentle', 1), ref('fi-med', 'MEDIUM', 'Moderate', 2), ref('fi-high', 'HIGH', 'Hard', 3)];
const TASK_STATUSES = [ref('ts-new', 'NOT_STARTED', 'Not started', 1), ref('ts-doing', 'IN_PROGRESS', 'In progress', 2), ref('ts-done', 'COMPLETED', 'Done', 3)];
const TASK_PRIORITIES = [ref('tp-low', 'LOW', 'Low', 1), ref('tp-med', 'MEDIUM', 'Medium', 2), ref('tp-high', 'HIGH', 'High', 3)];
// Placeholders: the suite never shows Arabic, and sacred text only ever comes from the API
const SURAHS = [
  { number: 1, name: 'Al-Fatihah', arabicName: '', meaning: 'The Opening', verseCount: 7, juzStart: 1, juzEnd: 1 },
  { number: 18, name: 'Al-Kahf', arabicName: '', meaning: 'The Cave', verseCount: 110, juzStart: 15, juzEnd: 16 },
  { number: 67, name: 'Al-Mulk', arabicName: '', meaning: 'The Sovereignty', verseCount: 30, juzStart: 29, juzEnd: 29 },
];
const OTHER_PRAYER_TYPES = [{ ...item('op-witr', 'Witr'), requiresRakahCount: true }, { ...item('op-duha', 'Duha'), requiresRakahCount: true }];
const DHIKR_TYPES = [{ ...item('dt-sub', 'Subhanallah'), arabicText: null }, { ...item('dt-ist', 'Istighfar'), arabicText: null }];
const FASTING_TYPES = [item('ft-vol', 'Voluntary'), item('ft-ram', 'Ramadan')];
const CHARITY_TYPES = [item('ct-sad', 'Sadaqah'), item('ct-zak', 'Zakat')];
const SUBJECTS = [item('su-fiqh', 'Fiqh'), item('su-seerah', 'Seerah')];
const MODES = [item('sm-read', 'Reading'), item('sm-class', 'Class')];
const ACTIVITIES = [item('fa-walk', 'Walking'), item('fa-run', 'Running')];
const FOODS = [item('nf-dates', 'Dates'), item('nf-honey', 'Honey')];
const FITRAH = [item('fp-miswak', 'Miswak'), item('fp-nails', 'Trimming nails')];

const INTENTION = { id: 'in-1', name: 'Be gentle at home', archivedAt: null, usageCount: 2 };
const SKILL = { id: 'sk-1', name: 'Arabic grammar', archivedAt: null, usageCount: 1 };
const TOPIC = { id: 'to-1', skillId: SKILL.id, name: 'Verb forms', isPending: true, archivedAt: null, usageCount: 0 };

const TIMES = {
  date: SMOKE_DAY,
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
  source: 'API' as const,
};
const CONFIG = {
  id: 'cfg-1',
  calculationMode: 'AUTOMATIC' as const,
  apiMethod: 'KARACHI' as const,
  asrMethod: null,
  manualFajr: null,
  manualZuhr: null,
  manualAsr: null,
  manualMaghrib: null,
  manualIsha: null,
  fajrAdjustment: 0,
  zuhrAdjustment: 0,
  asrAdjustment: 0,
  maghribAdjustment: 0,
  ishaAdjustment: 0,
  lastFetchedAt: STAMP,
};

const dailyPrayer = { id: 'dp-fajr', prayerName: 'FAJR' as const, prayerStatusId: 'st-on', prayerStatus: { id: 'st-on', name: 'PRAYED_ON_TIME' as const }, prayerLocationId: 'pl-home', prayerLocation: { id: 'pl-home', name: 'Home', isDefault: true }, khushuRating: 4, date: LOG_DAY, notes: null };
const quranLog = { id: 'ql-1', surahNumber: 18, surahName: 'Al-Kahf', quranActivityTypeId: 'qa-rec', quranActivityType: QURAN_TYPES[0], versesCount: 10, juzzNumber: 15, date: LOG_DAY, notes: null };
const dhikrLog = { id: 'dl-1', dhikrTypeId: 'dt-sub', dhikrType: DHIKR_TYPES[0], count: 33, date: LOG_DAY, notes: null };
const fastLog = { id: 'fl-1', fastingTypeId: 'ft-vol', fastingType: FASTING_TYPES[0], date: LOG_DAY, notes: null };
const charityLog = { id: 'cl-1', charityTypeId: 'ct-sad', charityType: CHARITY_TYPES[0], date: LOG_DAY, notes: null };
const otherPrayerLog = { id: 'ol-1', otherPrayerTypeId: 'op-witr', otherPrayerType: OTHER_PRAYER_TYPES[0], rakahs: 3, date: LOG_DAY, notes: null };
const studyLog = { id: 'sl-1', subjectId: 'su-fiqh', subject: SUBJECTS[0], studyModeId: 'sm-read', studyMode: MODES[0], durationMins: 30, date: LOG_DAY, notes: null };
const skillLog = { id: 'skl-1', skillId: SKILL.id, skill: SKILL, skillTopicId: TOPIC.id, skillTopic: TOPIC, progress: 50, date: LOG_DAY, notes: null };
const sleepLog = { id: 'sp-1', bedtime: '2026-12-13T17:00:00.000Z', wakeupTime: '2026-12-14T00:30:00.000Z', sleepQuality: 4, date: LOG_DAY, notes: null };
const fitnessLog = { id: 'fit-1', fitnessActivityId: 'fa-walk', fitnessActivity: ACTIVITIES[0], fitnessIntensityId: 'fi-low', fitnessIntensity: INTENSITIES[0], quantity: 30, quantityUnit: 'minutes' as const, date: LOG_DAY, notes: null };
const nutritionLog = { id: 'nu-1', nutritionFoodId: 'nf-dates', nutritionFood: FOODS[0], quantity: '3', date: LOG_DAY, notes: null };
const fitrahLog = { id: 'fr-1', practices: [{ practiceId: 'fp-miswak', practice: FITRAH[0] }], date: LOG_DAY, notes: null };
const hold = { id: 'ih-1', intentionId: INTENTION.id, intention: INTENTION, startDate: '2026-12-14T00:00:00.000Z', endDate: null, date: LOG_DAY, notes: null };
const task = { id: 'tk-1', title: 'Call my mother', date: LOG_DAY, intentionId: INTENTION.id, intention: INTENTION, taskPriorityId: 'tp-med', taskPriority: TASK_PRIORITIES[1], taskStatusId: 'ts-new', taskStatus: TASK_STATUSES[0], notes: null };

function daySummary(date: string, full: boolean) {
  return {
    date,
    dailyPrayers: full ? [dailyPrayer] : [],
    otherPrayers: full ? [{ id: otherPrayerLog.id, rakahs: 3, otherPrayerType: { id: 'op-witr', name: 'Witr' } }] : [],
    quran: full ? [{ id: quranLog.id, surahName: 'Al-Kahf', surahNumber: 18, versesCount: 10 }] : [],
    dhikr: full ? [{ id: dhikrLog.id, count: 33, dhikrType: { id: 'dt-sub', name: 'Subhanallah' } }] : [],
    fasting: full ? [{ id: fastLog.id, fastingType: { id: 'ft-vol', name: 'Voluntary' } }] : [],
    charity: full ? [{ id: charityLog.id, charityType: { id: 'ct-sad', name: 'Sadaqah' } }] : [],
    islamicStudy: full ? [{ id: studyLog.id, durationMins: 30, subject: { id: 'su-fiqh', name: 'Fiqh' } }] : [],
    skills: full ? [{ id: skillLog.id, skill: { id: SKILL.id, name: SKILL.name } }] : [],
    fitness: full ? [{ id: fitnessLog.id, quantity: 30, quantityUnit: 'minutes', fitnessActivity: { id: 'fa-walk', name: 'Walking' } }] : [],
    nutrition: full ? [{ id: nutritionLog.id, nutritionFood: { id: 'nf-dates', name: 'Dates' } }] : [],
    sleep: full ? [{ id: sleepLog.id, bedtime: sleepLog.bedtime, wakeupTime: sleepLog.wakeupTime }] : [],
    fitrahPractices: full ? [{ id: fitrahLog.id, practices: [{ practice: { id: 'fp-miswak', name: 'Miswak' } }] }] : [],
    tasks: full ? [{ id: task.id, title: task.title }] : [],
    intentions: full ? [{ id: hold.id, intentionId: INTENTION.id, intention: { id: INTENTION.id, name: INTENTION.name } }] : [],
    routine: full ? [{ itemId: ROUTINE_ITEM.id, date, amount: 1, unit: 'PAGES' as const, steps: [] }] : [],
  };
}

const ROUTINE_ITEM = {
  id: 'ri-1', kind: 'QURAN' as const, name: 'Quran', refId: null, part: 'MORNING' as const, sortOrder: 0, archivedAt: null, createdAt: STAMP,
  spans: [{ startDate: '2026-12-01', endDate: null, unit: 'PAGES' as const, target: 2, days: [0, 1, 2, 3, 4, 5, 6], prayers: [], steps: [] }],
};
/** Travel: half as much Quran. Not on, so today is as usual. */
const VERSION = {
  id: 'rv-1', kind: 'TRAVEL' as const, name: 'Travel', createdAt: STAMP,
  items: [{ itemId: ROUTINE_ITEM.id, plan: { unit: 'PAGES' as const, target: 1, days: [0, 1, 2, 3, 4, 5, 6], prayers: [], steps: [] }, only: false }],
};
const GOAL = {
  id: 'go-1', kind: 'KEEP' as const, title: 'Quran for a month', itemId: ROUTINE_ITEM.id, unit: null, target: 25, startDate: '2026-12-01', endDate: '2026-12-30', endedOn: null, steps: [], createdAt: STAMP, value: 9, reachedOn: null,
  milestones: [{ at: 7, title: null, reachedOn: '2026-12-09' }, { at: 13, title: null, reachedOn: null }, { at: 19, title: null, reachedOn: null }, { at: 25, title: null, reachedOn: null }],
};

function insights(startDate: string, endDate: string, full: boolean) {
  const inRange = SMOKE_DAY >= startDate && SMOKE_DAY <= endDate;
  const has = full && inRange;
  return {
    startDate,
    endDate,
    days: has ? [{ date: SMOKE_DAY, areas: ['prayer', 'quran', 'dhikr', 'study', 'skills', 'health', 'tasks'] as const, prayers: 1, quranVerses: 10, tasksDone: 0, routinePlanned: 1, routineKept: 0 }] : [],
    prayers: {
      logged: has ? 1 : 0,
      days: has ? 1 : 0,
      byPrayer: (['FAJR', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA'] as const).map((name) => ({ name, days: has && name === 'FAJR' ? 1 : 0 })),
      byStatus: has ? [{ name: 'PRAYED_ON_TIME', label: 'Prayed on time', count: 1 }] : [],
      byLocation: has ? [{ id: 'pl-home', name: 'Home', isDefault: true, count: 1 }] : [],
      byRating: has ? [{ rating: 4, count: 1 }] : [],
      other: has ? [{ id: 'op-witr', name: 'Witr', isDefault: true, count: 1, days: 1 }] : [],
    },
    quran: {
      verses: has ? 10 : 0,
      days: has ? 1 : 0,
      byActivity: has ? [{ name: 'RECITATION', label: 'Recitation', verses: 10 }] : [],
      bySurah: has ? [{ surahNumber: 18, surahName: 'Al-Kahf', verses: 10 }] : [],
    },
    dhikr: { count: has ? 33 : 0, days: has ? 1 : 0, byType: has ? [{ id: 'dt-sub', name: 'Subhanallah', count: 33 }] : [] },
    fasting: { count: has ? 1 : 0, byType: has ? [{ id: 'ft-vol', name: 'Voluntary', count: 1 }] : [] },
    charity: { count: has ? 1 : 0, byType: has ? [{ id: 'ct-sad', name: 'Sadaqah', count: 1 }] : [] },
    study: { minutes: has ? 30 : 0, sessions: has ? 1 : 0, days: has ? 1 : 0, bySubject: has ? [{ id: 'su-fiqh', name: 'Fiqh', minutes: 30 }] : [] },
    skills: has ? [{ id: SKILL.id, name: SKILL.name, archived: false, progressBefore: 25, firstProgress: 50, lastProgress: 50, entries: 1, topicsCovered: 0, topicsTotal: 1 }] : [],
    health: {
      days: has ? 1 : 0,
      sleep: { nights: has ? 1 : 0, typicalMinutes: has ? 450 : null, byQuality: has ? [{ quality: 4, nights: 1 }] : [] },
      movement: { minutes: has ? 30 : 0, days: has ? 1 : 0, byActivity: has ? [{ id: 'fa-walk', name: 'Walking', minutes: 30 }] : [] },
      foods: has ? [{ id: 'nf-dates', name: 'Dates', isDefault: true, days: 1 }] : [],
      fitrah: has ? [{ id: 'fp-miswak', name: 'Miswak', isDefault: true, days: 1 }] : [],
    },
    tasks: { done: 0 },
    routine: { planned: 0, kept: 0, items: has ? [{ id: ROUTINE_ITEM.id, name: ROUTINE_ITEM.name, kind: 'QURAN' as const, unit: 'PAGES' as const, planned: 0, kept: 0, amount: 1, keptDays: [], partDays: [SMOKE_DAY] }] : [] },
    intentions: has ? [{ id: hold.id, intentionId: INTENTION.id, name: INTENTION.name, startDate: SMOKE_DAY, endDate: null, date: SMOKE_DAY, tasksDone: 0 }] : [],
  };
}

type Query = Record<string, string | undefined>;

/** The GET answers (the envelope's `data`), by contract route. */
function getAnswer(route: string, query: Query, full: boolean): unknown {
  // A tracking list answers only the logs in the range asked for, as the API does
  const inRange = (date: string) => (!query.startDate || date.slice(0, 10) >= query.startDate) && (!query.endDate || date.slice(0, 10) <= query.endDate);
  const list = <T extends { date: string }>(items: T[]) => page(full ? items.filter((i) => inRange(i.date)) : []);
  switch (route) {
    case 'GET /auth/session':
    case 'GET /users/profile':
      return SMOKE_USER;
    case 'GET /auth/sessions':
      return [
        { id: 'se-1', deviceName: 'iPhone · iOS 18', appVersion: '1.0.0', userAgent: null, ipAddress: null, createdAt: STAMP, lastUsedAt: STAMP, current: true },
        ...(full ? [{ id: 'se-2', deviceName: 'Chrome on Windows', appVersion: null, userAgent: null, ipAddress: null, createdAt: STAMP, lastUsedAt: STAMP, current: false }] : []),
      ];
    case 'GET /users/onboarding/status':
      return { isOnboarded: true };
    case 'GET /prayer-times/config':
      return CONFIG;
    case 'GET /prayer-times/today':
      return TIMES;
    case 'GET /reference/countries':
      return [{ name: 'India', code: 'IN' }, { name: 'United Kingdom', code: 'GB' }];
    case 'GET /reference/prayer-statuses':
      return STATUSES;
    case 'GET /reference/quran-activity-types':
      return QURAN_TYPES;
    case 'GET /reference/fitness-intensities':
      return INTENSITIES;
    case 'GET /reference/surahs':
      return SURAHS;
    case 'GET /reference/task-statuses':
      return TASK_STATUSES;
    case 'GET /reference/task-priorities':
      return TASK_PRIORITIES;
    case 'GET /tracking/summary':
      return daySummary(query.date ?? SMOKE_DAY, full && (query.date ?? SMOKE_DAY) === SMOKE_DAY);
    case 'GET /tracking/summary/days': {
      const { startDate = SMOKE_DAY, endDate = SMOKE_DAY } = query;
      const has = full && SMOKE_DAY >= startDate && SMOKE_DAY <= endDate;
      return { startDate, endDate, days: has ? [{ date: SMOKE_DAY, total: 14, counts: { dailyPrayers: 1, quran: 1 } }] : [] };
    }
    case 'GET /tracking/summary/insights':
      return insights(query.startDate ?? SMOKE_DAY, query.endDate ?? SMOKE_DAY, full);
    case 'GET /tracking/summary/first-day':
      return { date: full ? SMOKE_DAY : null };
    case 'GET /routine/items':
      return full ? [ROUTINE_ITEM] : [];
    case 'GET /routine/calendar':
      return { versions: full ? [VERSION] : [], switches: [], excused: [] };
    case 'GET /own/lists':
      return [];
    case 'GET /reminders':
    case 'PUT /reminders':
      return { how: null, habits: [], own: [], changed: 0, phones: [] };
    case 'GET /routine/goals':
      return full ? [GOAL] : [];
    case 'GET /tracking/prayers/daily':
      return list([dailyPrayer]);
    case 'GET /tracking/prayers/other':
      return list([otherPrayerLog]);
    case 'GET /tracking/quran':
      return list([quranLog]);
    case 'GET /quran/kept':
      return full
        ? {
            places: [{ id: 'cplace0001', surah: 67, verse: 16, date: SMOKE_DAY, changed: 2 }, { id: 'cplace0002', surah: 18, verse: 10, date: SMOKE_DAY, changed: 1 }],
            marks: [{ surah: 67, verse: 15, date: SMOKE_DAY, at: 1 }],
            notes: [{ surah: 67, verse: 13, date: SMOKE_DAY, at: 2, text: 'Before I speak today, remember this.' }],
          }
        : { places: [], marks: [], notes: [] };
    case 'GET /tracking/dhikr':
      return list([dhikrLog]);
    case 'GET /tracking/fasting':
      return list([fastLog]);
    case 'GET /tracking/charity':
      return list([charityLog]);
    case 'GET /tracking/islamic-study':
      return list([studyLog]);
    case 'GET /tracking/skills':
      return list([skillLog]);
    case 'GET /tracking/sleep':
      return list([sleepLog]);
    case 'GET /tracking/fitness':
      return list([fitnessLog]);
    case 'GET /tracking/nutrition':
      return list([nutritionLog]);
    case 'GET /tracking/fitrah-practices':
      return list([fitrahLog]);
    case 'GET /tracking/intentions':
      return list([hold]);
    case 'GET /tracking/tasks':
      return list([task]);
    case 'GET /customization/prayer-locations':
      return PLACES;
    case 'GET /customization/other-prayer-types':
      return OTHER_PRAYER_TYPES;
    case 'GET /customization/dhikr-types':
      return DHIKR_TYPES;
    case 'GET /customization/fasting-types':
      return FASTING_TYPES;
    case 'GET /customization/charity-types':
      return CHARITY_TYPES;
    case 'GET /customization/islamic-study-subjects':
      return SUBJECTS;
    case 'GET /customization/study-modes':
      return MODES;
    case 'GET /customization/fitness-activities':
      return ACTIVITIES;
    case 'GET /customization/nutrition-foods':
      return FOODS;
    case 'GET /customization/fitrah-practices':
      return FITRAH;
    case 'GET /customization/skills':
      return full ? [SKILL] : [];
    case 'GET /customization/skills/{skillId}/topics':
      return full ? [TOPIC] : [];
    case 'GET /customization/intentions':
      return full ? [INTENTION] : [];
    default:
      return undefined;
  }
}

/** The ids the typical account has, for routes that take one. */
export const SMOKE_IDS = { skill: SKILL.id, intention: INTENTION.id, version: VERSION.id } as const;

let mode: Mode = 'typical';
/** Every request, as "METHOD path". */
export const requests: string[] = [];
/** Routes the fake server had no answer for (the suite fails on any). */
export const unanswered: string[] = [];

export function setServerMode(next: Mode): void {
  mode = next;
}

function reply(config: InternalAxiosRequestConfig, status: number, data: unknown, headers: Record<string, string> = { 'content-type': 'application/json' }): AxiosResponse {
  const response = { status, statusText: '', data, headers, config } as AxiosResponse;
  if (status >= 400) throw new AxiosError(`Request failed with status code ${status}`, status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST, config, undefined, response);
  return response;
}

const RENDER_502 = '<!DOCTYPE html><html><head><title>502 Bad Gateway</title></head><body>Service waking up</body></html>';

export const smokeAdapter: AxiosAdapter = async (config) => {
  const method = String(config.method ?? 'get').toUpperCase();
  const url = String(config.url ?? '');
  if (mode === 'closed') {
    // A wake left waiting by a finished test ends at its next ping instead of pinging on for 90 s
    if (url === '/health') return reply(config, 200, { status: 'ok' });
    throw new CanceledError(undefined, undefined, config);
  }
  requests.push(`${method} ${url}`);
  if (mode === 'offline') throw new AxiosError('Network Error', AxiosError.ERR_NETWORK, config);
  if (mode === 'waking') return reply(config, 502, RENDER_502, { 'content-type': 'text/html' });
  if (url === '/health') return reply(config, 200, { status: 'ok' });
  if (url === '/health/db') return reply(config, 200, { status: 'ok', database: 'connected' });
  if (mode === 'error') return reply(config, 500, { success: false, error: { code: 'INTERNAL_ERROR', message: 'Something went wrong on our side' } });

  const route = matchRoute(method, url);
  if (method === 'GET' && route) {
    const query = Object.fromEntries(Object.entries((config.params ?? {}) as Record<string, unknown>).map(([k, v]) => [k, v == null ? undefined : String(v)]));
    const data = getAnswer(route, query, mode === 'typical');
    if (data !== undefined) return reply(config, 200, { success: true, data });
  }
  if (route === 'POST /auth/logout' || route === 'POST /auth/logout-all') return reply(config, 200, { success: true, data: null });
  // Updating the calculated times (the web's Update button, the phone's pull-down) answers today's times
  if (route === 'POST /prayer-times/refresh') return reply(config, 200, { success: true, data: getAnswer('GET /prayer-times/today', {}, mode === 'typical') });
  // A write the walk made (a tap that saves): the server is unreachable for it, so it waits in the
  // outbox as it would offline. Answering writes would need a contract-true echo for each.
  if (method !== 'GET') throw new AxiosError('Network Error', AxiosError.ERR_NETWORK, config);
  unanswered.push(`${method} ${url}`);
  return reply(config, 404, { success: false, error: { code: 'NOT_FOUND', message: 'No such route in the smoke server' } });
};
