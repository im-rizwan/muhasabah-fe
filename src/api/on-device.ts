import type { AsrMethod, CalculationMethod, FivePrayer, GoalKind, GoalStep, OwnKind, RoutineKind, RoutinePart, RoutineSpot, RoutineStep, RoutineUnit, Sex, VersionKind } from './schemas';

/**
 * What the app asks of itself and the old spec doesn't know. Entries and
 * everything made of them never leave the device readable, so the server
 * inside the app (src/ledger/server) answers these, and what they take is
 * written down here. What they answer is in responses.ts, like the rest.
 *
 * A route the spec has too is here when it takes or answers more by now.
 */
export interface PlanBody {
  unit: RoutineUnit;
  target: number;
  days?: number[];
  prayers?: FivePrayer[];
  steps?: RoutineStep[];
  /** So many times a week, on whichever days. */
  perWeek?: number;
  /** What a count is called: "glasses". */
  word?: string;
  /** Every so many days, counted from a day. */
  every?: { days: number; from: string };
  /** Dates in the Islamic or the calendar month. */
  month?: { of: 'ISLAMIC' | 'CALENDAR'; on: number[] };
}

interface AboutBody {
  age?: number | null;
  latitude?: number;
  longitude?: number;
  birthDate?: string | null;
  timeAhead?: boolean;
  sex?: Sex | null;
}

interface QuranBody {
  /** The device knows it from the number; the spec takes it too. */
  surahName?: string;
  surahNumber?: number;
  quranActivityTypeId?: string;
  versesCount?: number;
  fromVerse?: number | null;
  toVerse?: number | null;
  juzzNumber?: number | null;
  date?: string;
  notes?: string | null;
}

export interface OnDevice {
  'GET /users/profile': undefined;
  'PUT /users/profile': AboutBody & { displayName?: string; city?: string; country?: string };
  'POST /users/onboarding': AboutBody & { displayName: string; city: string; country: string };
  'GET /prayer-times/config': undefined;
  'PUT /prayer-times/config': {
    calculationMode: 'AUTOMATIC' | 'MANUAL';
    apiMethod?: CalculationMethod;
    asrMethod?: AsrMethod;
    manualTimes?: Record<'fajr' | 'zuhr' | 'asr' | 'maghrib' | 'isha', string>;
  };
  'GET /tracking/summary': undefined;
  'GET /tracking/summary/insights': undefined;

  /** `fromVerse` and `toVerse`: which verses, when that is known. Together or not at all, and `versesCount` is how many that is. */
  'POST /tracking/quran': QuranBody & { surahNumber: number; quranActivityTypeId: string; versesCount: number; date: string };
  'PUT /tracking/quran/{id}': QuranBody;
  /** The reader's places, bookmarks and notes. `date` is the day it is for the person; `verse` in an address is "67:13". */
  'GET /quran/kept': undefined;
  /** `id`: the reading that goes on. Without one it is another reading. */
  'PUT /quran/place': { surah: number; verse: number; date: string; id?: string };
  'PUT /quran/marks/{verse}': { on: boolean; date: string };
  /** An empty text takes the note away. */
  'PUT /quran/notes/{verse}': { text: string; date: string };

  'GET /routine/items': undefined;
  'POST /routine/items': PlanBody & { kind: RoutineKind; name: string; refId?: string; part?: RoutinePart; startDate: string; onlyIn?: string; ibadah?: boolean; spot?: RoutineSpot };
  /** `spots`: where they stand in the day, by their id. With them it is the whole order, and of two devices the later one's holds. */
  'PUT /routine/order': { ids: string[]; spots?: Record<string, RoutineSpot> };
  /** `ibadah`: whether it stands with their ibadah on Today; null leaves that to the app again. */
  'PUT /routine/items/{id}': { name?: string; refId?: string | null; part?: RoutinePart; ibadah?: boolean | null };
  'PUT /routine/items/{id}/plan': PlanBody & { from: string };
  /** The routines beside the main one that it is in; none: it's in the main one. */
  'PUT /routine/items/{id}/routines': { from: string; in: string[] };
  'POST /routine/items/{id}/pause': { from: string };
  'POST /routine/items/{id}/resume': { from: string };
  'POST /routine/items/{id}/archive': { from: string };
  'POST /routine/items/{id}/unarchive': { from: string };
  'PUT /routine/items/{id}/days/{date}': { amount?: number; steps?: string[]; raise?: boolean };

  'GET /routine/goals': undefined;
  'POST /routine/goals': { kind: GoalKind; title: string; itemId?: string; itemIds?: string[]; target?: number; startDate: string; endDate?: string | null; steps?: GoalStep[] };
  'PUT /routine/goals/{id}/end': { endedOn: string | null };
  'PUT /routine/goals/{id}/steps/{stepId}': { doneOn: string | null };
  'PUT /routine/goals/{id}': { /** The days it stood still that its last day was moved for. */ movedFor?: number; title?: string; target?: number; endDate?: string | null; steps?: GoalStep[] };

  /** The versions, when each is on, and the excused days. */
  'GET /routine/calendar': undefined;
  'POST /routine/versions': { kind: VersionKind; name: string };
  'PUT /routine/versions/{id}': { name: string };
  'DELETE /routine/versions/{id}': { from: string };
  /** What a version says of one habit: nothing of its own, left out, or another size. */
  'PUT /routine/versions/{id}/items/{itemId}': { from: string; as: 'SAME' | 'OUT' } | ({ from: string; as: 'OWN' } & PlanBody);
  /** No last day: it's on until it's turned off. */
  'POST /routine/switches': { versionId: string; startDate: string; endDate: string | null };
  'PUT /routine/switches/{id}': { startDate?: string; endDate: string | null };
  'DELETE /routine/switches/{id}': undefined;
  'POST /routine/excused': { startDate: string };
  /** The last of them; before the first takes them all back. */
  'PUT /routine/excused/{id}': { endDate?: string | null; wanted?: true };

  /** The lists the person made, the ones put away included, each with what is in it. */
  'GET /own/lists': undefined;
  'POST /own/lists': { name: string; icon: string; place?: string };
  'PUT /own/lists/{id}': { name?: string; icon?: string; place?: string | null; archived?: boolean };
  /** `entries`: also everything that was logged in it. Without it, one with entries is refused. */
  'DELETE /own/lists/{id}': { entries?: boolean };
  'PUT /own/order': { ids: string[] };
  'POST /own/lists/{id}/items': OwnItemBody;
  /** What is kept of a thing (`kind`, `pair`) can't change once something is logged. */
  'PUT /own/lists/{id}/items/{itemId}': Partial<Omit<OwnItemBody, 'word' | 'when'>> & { word?: string | null; when?: OwnWhen | null; archived?: boolean };
  'DELETE /own/lists/{id}/items/{itemId}': { entries?: boolean };
  'PUT /own/lists/{id}/order': { ids: string[] };
  /** Newest first. */
  'GET /own/items/{itemId}/entries': undefined;
  'POST /own/entries': { itemId: string; date: string } & OwnValue;
  'PUT /own/entries/{id}': { date?: string } & { [K in keyof OwnValue]: OwnValue[K] | null };
  'DELETE /own/entries/{id}': undefined;

  /** How the person wants to be reminded, and which of their phones do it. */
  'GET /reminders': undefined;
  /** Only what is named changes. `whole`: a habit that isn't named has no reminder of its own any more. `alone`: the other phones stop. */
  'PUT /reminders': {
    how?: Record<string, unknown>;
    habits?: { id: string; reminder: Record<string, unknown> | null }[];
    own?: { id: string; reminder: Record<string, unknown> | null }[];
    whole?: boolean;
    phone?: { id: string; name: string; on: boolean; seen: string };
    alone?: boolean;
  };
}

type OwnWhen = { days: number[]; every?: PlanBody['every']; month?: PlanBody['month'] };
interface OwnItemBody {
  name: string;
  kind: OwnKind;
  word?: string;
  pair?: boolean;
  when?: OwnWhen;
  perDay?: number;
}
interface OwnValue {
  n?: number;
  m?: number;
  t?: string;
  notes?: string;
}
