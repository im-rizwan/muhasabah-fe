/**
 * The response contract: for every route the app calls, the zod schema of
 * what it answers (`schemas.ts`). The client looks each answer up here and,
 * in development and tests, checks it (`validation.ts`); a route the app
 * calls that isn't listed here fails the same way, so nothing goes unchecked.
 *
 * At compile time each schema is compared with the spec's response schema for
 * its route (`ContractMismatch`): the build breaks when they disagree, except
 * for the gaps listed in `KnownSpecGaps` (fields the backend sends and the app
 * reads that its spec doesn't document yet). That list must stay exact: when
 * the spec gains one of them, the build asks for it to be removed here.
 */
import { z } from 'zod';
import type { ContractMismatch, Route, SpecData } from './contract';
import * as s from './schemas';

type ResponseContract =
  /** `{ success: true, data, message? }` */
  | { kind: 'data'; schema: z.ZodType }
  /** 204 No Content */
  | { kind: 'empty' }
  /** A body without the envelope (/health only). */
  | { kind: 'raw'; schema: z.ZodType };

const data = <T extends z.ZodType>(schema: T) => ({ kind: 'data' as const, schema });
const raw = <T extends z.ZodType>(schema: T) => ({ kind: 'raw' as const, schema });
const empty = { kind: 'empty' as const };

/** The tracking lists: each one's GET page, POST and PUT answer the log, DELETE is a 204. */
function trackingList<P extends string, T extends z.ZodType>(path: P, log: T) {
  return {
    [`GET ${path}`]: data(s.paginated(log)),
    [`POST ${path}`]: data(log),
    [`PUT ${path}/{id}`]: data(log),
    [`DELETE ${path}/{id}`]: empty,
  } as { [K in `GET ${P}`]: ReturnType<typeof data<ReturnType<typeof s.paginated<T>>>> } & {
    [K in `POST ${P}` | `PUT ${P}/{id}`]: ReturnType<typeof data<T>>;
  } & { [K in `DELETE ${P}/{id}`]: typeof empty };
}

/**
 * One of the person's lists: the list, adding, renaming, removing (a 204;
 * 409 ITEM_IN_USE when logs use it), archiving and bringing back an item.
 */
function customizationList<P extends string, T extends z.ZodType>(path: P, item: T) {
  return {
    [`GET ${path}`]: data(z.array(item)),
    [`POST ${path}`]: data(item),
    [`PUT ${path}/{id}`]: data(item),
    [`DELETE ${path}/{id}`]: empty,
    [`POST ${path}/{id}/archive`]: data(item),
    [`POST ${path}/{id}/unarchive`]: data(item),
  } as { [K in `GET ${P}`]: ReturnType<typeof data<z.ZodArray<T>>> } & {
    [K in `POST ${P}` | `PUT ${P}/{id}` | `POST ${P}/{id}/archive` | `POST ${P}/{id}/unarchive`]: ReturnType<typeof data<T>>;
  } & { [K in `DELETE ${P}/{id}`]: typeof empty };
}

/** A single skill or topic, as a write answers it: lists alone count the logs that use it. */
const skillAnswer = s.skill.omit({ usageCount: true });
const topicAnswer = s.skillTopic.omit({ usageCount: true });
/** An intention as archive and unarchive answer it: the list alone counts the tasks and holds that use it. */
const intentionAnswer = s.intention.omit({ usageCount: true });

export const responses = {
  'GET /health': raw(s.health),
  'GET /health/db': raw(s.healthDb),

  // Auth
  'POST /auth/register': data(s.registerResponse),
  'POST /auth/verify-email': data(s.authResponse),
  'POST /auth/resend-verification': data(s.messageResponse),
  'POST /auth/login': data(s.authResponse),
  'POST /auth/forgot-password': data(s.messageResponse),
  'POST /auth/resend-reset-otp': data(s.messageResponse),
  'POST /auth/verify-reset-otp': data(s.resetTokenResponse),
  'POST /auth/reset-password': data(s.authResponse),
  'POST /auth/refresh': data(s.authTokens),
  'POST /auth/logout': data(s.noData),
  'POST /auth/logout-all': data(s.noData),
  'PUT /auth/password': data(s.authResponse),
  'GET /auth/sessions': data(z.array(s.session)),
  'DELETE /auth/sessions/{id}': data(s.noData),
  'GET /auth/session': data(s.account),
  'POST /auth/delete-account/initiate': data(s.messageResponse),
  'POST /auth/delete-account/confirm': data(s.deletionResponse),

  // Users
  'GET /users/profile': data(s.user),
  'PUT /users/profile': data(s.user),
  'POST /users/onboarding': data(s.user),
  'GET /users/onboarding/status': data(s.onboardingStatus),
  'POST /users/email/request': data(s.messageResponse),
  'POST /users/email/confirm': data(s.emailChangeResponse),

  // Prayer times
  'GET /prayer-times/config': data(s.prayerTimesConfig),
  'PUT /prayer-times/config': data(s.prayerTimesConfig),
  'PATCH /prayer-times/adjustments': data(s.prayerTimesConfig),
  'GET /prayer-times/today': data(s.todayPrayerTimes),
  'POST /prayer-times/refresh': data(s.todayPrayerTimes),

  // Reference
  'GET /reference/countries': data(z.array(s.country)),
  'GET /reference/prayer-statuses': data(z.array(s.prayerStatusRef)),
  'GET /reference/quran-activity-types': data(z.array(s.referenceRow)),
  'GET /reference/fitness-intensities': data(z.array(s.referenceRow)),
  'GET /reference/surahs': data(z.array(s.surah)),
  'GET /reference/task-statuses': data(z.array(s.referenceRow)),
  'GET /reference/task-priorities': data(z.array(s.referenceRow)),

  // Day summaries
  'GET /tracking/summary': data(s.daySummary),
  'GET /tracking/summary/days': data(s.daysSummary),
  'GET /tracking/summary/insights': data(s.rangeInsights),
  'GET /tracking/summary/first-day': data(s.firstDay),

  // Routine and goals
  'GET /routine/items': data(z.array(s.routineItem)),
  'POST /routine/items': data(s.routineItem),
  'PUT /routine/order': data(z.array(s.routineItem)),
  'PUT /routine/items/{id}': data(s.routineItem),
  'DELETE /routine/items/{id}': empty,
  'PUT /routine/items/{id}/plan': data(s.routineItem),
  'PUT /routine/items/{id}/routines': data(s.routineItem),
  'POST /routine/items/{id}/pause': data(s.routineItem),
  'POST /routine/items/{id}/resume': data(s.routineItem),
  'POST /routine/items/{id}/archive': data(s.routineItem),
  'POST /routine/items/{id}/unarchive': data(s.routineItem),
  'PUT /routine/items/{id}/days/{date}': data(s.routineEntry),
  'GET /routine/calendar': data(s.routineCalendar),
  'POST /routine/versions': data(s.routineCalendar),
  'PUT /routine/versions/{id}': data(s.routineCalendar),
  'DELETE /routine/versions/{id}': data(s.routineCalendar),
  'PUT /routine/versions/{id}/items/{itemId}': data(s.routineCalendar),
  'POST /routine/switches': data(s.routineCalendar),
  'PUT /routine/switches/{id}': data(s.routineCalendar),
  'DELETE /routine/switches/{id}': data(s.routineCalendar),
  'POST /routine/excused': data(s.routineCalendar),
  'PUT /routine/excused/{id}': data(s.routineCalendar),
  'GET /routine/goals': data(z.array(s.goal)),
  'POST /routine/goals': data(s.goal),
  'PUT /routine/goals/{id}': data(s.goal),
  'PUT /routine/goals/{id}/end': data(s.goal),
  'PUT /routine/goals/{id}/steps/{stepId}': data(s.goal),
  'DELETE /routine/goals/{id}': empty,

  // Lists of the person's own
  'GET /own/lists': data(z.array(s.ownList)),
  'POST /own/lists': data(s.ownList),
  'PUT /own/lists/{id}': data(s.ownList),
  'DELETE /own/lists/{id}': empty,
  'PUT /own/order': data(z.array(s.ownList)),
  'POST /own/lists/{id}/items': data(s.ownItem),
  'PUT /own/lists/{id}/items/{itemId}': data(s.ownItem),
  'DELETE /own/lists/{id}/items/{itemId}': empty,
  'PUT /own/lists/{id}/order': data(s.ownList),
  'GET /own/items/{itemId}/entries': data(z.array(s.ownEntry)),
  'POST /own/entries': data(s.ownEntry),
  'PUT /own/entries/{id}': data(s.ownEntry),
  'DELETE /own/entries/{id}': empty,

  // Reminders
  'GET /reminders': data(s.sharedReminders),
  'PUT /reminders': data(s.sharedReminders),

  // Tracking
  ...trackingList('/tracking/prayers/daily', s.dailyPrayerLog),
  ...trackingList('/tracking/prayers/other', s.otherPrayerLog),
  ...trackingList('/tracking/quran', s.quranLog),
  ...trackingList('/tracking/dhikr', s.dhikrLog),
  ...trackingList('/tracking/fasting', s.fastingLog),
  ...trackingList('/tracking/charity', s.charityLog),
  ...trackingList('/tracking/islamic-study', s.studyLog),
  ...trackingList('/tracking/skills', s.skillProgressLog),
  ...trackingList('/tracking/sleep', s.sleepLog),
  ...trackingList('/tracking/fitness', s.fitnessLog),
  ...trackingList('/tracking/nutrition', s.nutritionLog),
  ...trackingList('/tracking/fitrah-practices', s.fitrahLog),
  ...trackingList('/tracking/intentions', s.intentionHold),
  ...trackingList('/tracking/tasks', s.task),

  // What a person keeps in the Quran
  'GET /quran/kept': data(s.quranKept),
  'PUT /quran/place': data(s.quranPlace),
  'PUT /quran/marks/{verse}': data(s.quranKept),
  'PUT /quran/notes/{verse}': data(s.quranKept),

  // The person's lists
  ...customizationList('/customization/prayer-locations', s.prayerLocation),
  ...customizationList('/customization/other-prayer-types', s.otherPrayerType),
  ...customizationList('/customization/dhikr-types', s.dhikrType),
  ...customizationList('/customization/fasting-types', s.listItem),
  ...customizationList('/customization/charity-types', s.listItem),
  ...customizationList('/customization/islamic-study-subjects', s.listItem),
  ...customizationList('/customization/study-modes', s.listItem),
  ...customizationList('/customization/fitness-activities', s.listItem),
  ...customizationList('/customization/nutrition-foods', s.listItem),
  ...customizationList('/customization/fitrah-practices', s.listItem),

  // Skills and their topics
  'GET /customization/skills': data(z.array(s.skill)),
  'POST /customization/skills': data(s.skill),
  'PUT /customization/skills/{id}': data(s.skill),
  'DELETE /customization/skills/{id}': empty,
  'POST /customization/skills/{id}/archive': data(skillAnswer),
  'POST /customization/skills/{id}/unarchive': data(skillAnswer),
  'GET /customization/skills/{skillId}/topics': data(z.array(s.skillTopic)),
  'POST /customization/skills/{skillId}/topics': data(s.skillTopic),
  'PATCH /customization/skills/{skillId}/topics/{topicId}': data(s.skillTopic),
  'DELETE /customization/skills/{skillId}/topics/{topicId}': empty,
  'POST /customization/skills/{skillId}/topics/{topicId}/archive': data(topicAnswer),
  'POST /customization/skills/{skillId}/topics/{topicId}/unarchive': data(topicAnswer),

  // Intentions (no built-ins)
  'GET /customization/intentions': data(z.array(s.intention)),
  'POST /customization/intentions': data(s.intention),
  'PUT /customization/intentions/{id}': data(s.intention),
  'DELETE /customization/intentions/{id}': empty,
  'POST /customization/intentions/{id}/archive': data(intentionAnswer),
  'POST /customization/intentions/{id}/unarchive': data(intentionAnswer),
} satisfies { [R in Route]?: ResponseContract };

/** Every route the app calls. */
export type AppRoute = keyof typeof responses;

/** What a route answers, as the app reads it: the envelope's `data` (null for a 204). */
export type Data<R extends AppRoute> = (typeof responses)[R] extends { schema: infer S extends z.ZodType } ? z.infer<S> : null;

export function responseContract(route: string): ResponseContract | undefined {
  return (responses as Record<string, ResponseContract>)[route];
}

// ---------------------------------------------------------------------------
// The response contract against the spec, at compile time
// ---------------------------------------------------------------------------

type Mismatches = { [R in AppRoute]: ContractMismatch<Data<R>, SpecData<R>, `${R} data`> }[AppRoute];

/**
 * Fields the app reads that the backend sends but its openapi.yaml doesn't
 * document (or documents differently). Each is checked at run time against
 * the real backend instead (e2e/contract.e2e.test.ts); report them to the
 * backend so its spec catches up.
 */
type KnownSpecGaps =
  // Only the new server lets them wait
  | 'POST /auth/delete-account/confirm data.removalDue: not in the spec'
  | 'POST /users/email/confirm data.changeDue: not in the spec'
  // Only ever kept on the device; the server's own answers never hold it
  | 'POST /auth/verify-email data.user.sex: not in the spec'
  | 'POST /auth/login data.user.sex: not in the spec'
  | 'POST /auth/reset-password data.user.sex: not in the spec'
  | 'PUT /auth/password data.user.sex: not in the spec'
  | 'GET /auth/session data.sex: not in the spec'
  // GET /customization/other-prayer-types documents its own item shape, without the fields every list has
  | 'GET /customization/other-prayer-types data[].userId: not in the spec'
  | 'GET /customization/other-prayer-types data[].usageCount: not in the spec'
  | 'GET /customization/other-prayer-types data[].archivedAt: not in the spec'
  // Archive and unarchive answers are documented as the generic CustomizationItem, without each list's own fields
  | 'POST /customization/other-prayer-types/{id}/archive data.requiresRakahCount: not in the spec'
  | 'POST /customization/other-prayer-types/{id}/unarchive data.requiresRakahCount: not in the spec'
  | 'POST /customization/dhikr-types/{id}/archive data.arabicText: not in the spec'
  | 'POST /customization/dhikr-types/{id}/unarchive data.arabicText: not in the spec'
  // Topics are documented as { id, name, isPending } (lists) and { id, name, archivedAt } (archive, unarchive)
  | 'GET /customization/skills/{skillId}/topics data[].skillId: not in the spec'
  | 'GET /customization/skills/{skillId}/topics data[].archivedAt: not in the spec'
  | 'GET /customization/skills/{skillId}/topics data[].usageCount: not in the spec'
  | 'POST /customization/skills/{skillId}/topics/{topicId}/archive data.skillId: not in the spec'
  | 'POST /customization/skills/{skillId}/topics/{topicId}/archive data.isPending: not in the spec'
  | 'POST /customization/skills/{skillId}/topics/{topicId}/unarchive data.skillId: not in the spec'
  | 'POST /customization/skills/{skillId}/topics/{topicId}/unarchive data.isPending: not in the spec'
  // /refresh documents source as any string; /today (same answer) has the enum
  | 'POST /prayer-times/refresh data.source: type differs';

/**
 * The spec's routes the app doesn't call, each with why. Together with the
 * response contract they must cover the spec exactly: a route the backend
 * adds breaks the build (`EveryRouteAccountedFor`) until it is given a
 * response contract above or listed here, and a route listed here that the
 * app starts calling must leave the list (`NotCalledButCalled`).
 */
type NotCalledByTheApp = Listed<
  // Each surah carries its juz range (GET /reference/surahs)
  | 'GET /reference/juzz'
  // One log by id: the app reads logs by day and range, and every write answers the log it saved
  | 'GET /tracking/prayers/daily/{id}'
  | 'GET /tracking/prayers/other/{id}'
  | 'GET /tracking/quran/{id}'
  | 'GET /tracking/dhikr/{id}'
  | 'GET /tracking/fasting/{id}'
  | 'GET /tracking/charity/{id}'
  | 'GET /tracking/islamic-study/{id}'
  | 'GET /tracking/skills/{id}'
  | 'GET /tracking/sleep/{id}'
  | 'GET /tracking/fitness/{id}'
  | 'GET /tracking/nutrition/{id}'
  | 'GET /tracking/fitrah-practices/{id}'
  | 'GET /tracking/intentions/{id}'
  | 'GET /tracking/tasks/{id}'
  // Clearing a day is setting it to nothing (PUT with an amount of 0), so a tick and its Undo are one kind of write
  | 'DELETE /routine/items/{id}/days/{date}'
>;
type Listed<T extends Route> = T;

/** Breaks the build when the spec has a route that is neither in the response contract nor in `NotCalledByTheApp`. */
export type EveryRouteAccountedFor = NoneOf<Exclude<Route, AppRoute | NotCalledByTheApp>>;
/** Breaks the build when a route in `NotCalledByTheApp` has a response contract: take it off the list. */
export type NotCalledButCalled = NoneOf<Extract<NotCalledByTheApp, AppRoute>>;

/** Holds only when T is never; otherwise the build error spells out T. */
type NoneOf<T extends never> = T;

/**
 * Breaks the build when the app's schemas and the spec disagree; the error
 * names each field. Fix the schema in `schemas.ts` when the app is wrong, or,
 * when the backend really sends it that way, add it to `KnownSpecGaps` and
 * report the spec gap to the backend.
 */
export type DisagreesWithSpec = NoneOf<Exclude<Mismatches, KnownSpecGaps>>;
/** Breaks the build when the spec has caught up with a listed gap: remove it from `KnownSpecGaps`. */
export type NoLongerASpecGap = NoneOf<Exclude<KnownSpecGaps, Mismatches>>;
