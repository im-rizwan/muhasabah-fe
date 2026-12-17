import { authApi } from '@/api/auth';
import { __setAdapterForTests, api, http, setSessionExpiredHandler } from '@/api/client';
import { toApiError, type ApiError } from '@/api/errors';
import { growthApi, readAll, type FitnessLog, type FitrahLog, type ListItem, type NutritionLog, type SkillProgressLog, type SkillTopic, type SleepLog, type StudyLog } from '@/api/growth';
import type { Envelope } from '@/api/types';
import { usersApi } from '@/api/users';
import { shiftDay, today } from '@/features/growth/shared/dates';
import { addGrowthListItem } from '@/features/growth/shared/mutations';
import {
  archiveSkill,
  archiveTopic,
  createSkill,
  createTopic,
  progressMutations,
  removeSkill,
  removeTopic,
  renameSkill,
  studyMutations,
  unarchiveSkill,
  unarchiveTopic,
  updateTopic,
} from '@/features/growth/study/mutations';
import { fitrahMutations, foodMutations, moveMutations, sleepMutations } from '@/features/growth/health/mutations';
import { tokenStore } from '@/services/tokens';
import type { OfflineMutationDefinition, OutboxRequest } from '@/sync';
import type { AxiosAdapter } from 'axios';
import { nodeHttpAdapter } from './node-adapter';
import { latestOtp } from './db';

jest.mock('@/constants/config', () => ({
  Config: { apiUrl: process.env.E2E_API_URL ?? 'http://localhost:3001/api/v1', appEnv: 'test', sentryDsn: '' },
}));
jest.mock('@/services/user-agent', () => ({ buildUserAgent: () => 'Muhasabah/1.0 (iPhone; iOS 18)' }));
jest.mock('@/services/secure-storage', () => {
  const store = new Map<string, string>();
  return {
    secureStorage: {
      get: async (k: string) => store.get(k) ?? null,
      set: async (k: string, v: string) => void store.set(k, v),
      remove: async (k: string) => void store.delete(k),
    },
  };
});
jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

/**
 * The shared node adapter drops `params` and turns an empty (204) body into null,
 * where axios in the app gives ''. Both matter here: lists are read by date range
 * and with includeArchived, and clears answer 204.
 */
const adapter: AxiosAdapter = async (config) => {
  const query = new URLSearchParams(
    Object.entries((config.params ?? {}) as Record<string, unknown>)
      .filter(([, v]) => v !== undefined && v !== null)
      .map(([k, v]) => [k, String(v)])
  ).toString();
  const res = await nodeHttpAdapter({ ...config, params: undefined, url: query ? `${config.url}?${query}` : config.url });
  return res.data === null ? { ...res, data: '' } : res;
};

const fails = (p: Promise<unknown>) =>
  p.then(
    () => {
      throw new Error('expected a failure');
    },
    (e: ApiError) => e
  );

/** Sends a write exactly as the outbox would: the definition's own request, through the same axios instance (PATCH included). */
async function send<V, T = unknown>(def: OfflineMutationDefinition<V, any>, vars: V): Promise<T> {
  return sendRequest<T>(def.request(vars, { clientId: 'e2e' }));
}

async function sendRequest<T>(req: OutboxRequest): Promise<T> {
  try {
    const res = await http.request<Envelope<T>>({ method: req.method, url: req.path, data: req.body });
    return res.data?.data as T;
  } catch (error) {
    throw toApiError(error);
  }
}

/** What the outbox does on a conflict: asks the definition, then sends its fix (or takes its answer). */
async function resolveConflict<V, T>(def: OfflineMutationDefinition<V, any>, vars: V, error: ApiError): Promise<T> {
  const fix = await def.onConflict!(error, { request: def.request(vars, { clientId: 'e2e' }), vars });
  if (!fix || fix === 'resolved') throw new Error('no fix for the conflict');
  if ('resolved' in fix) return fix.data as T;
  return sendRequest<T>(fix as OutboxRequest);
}

const stamp = Date.now();
const email = `e2e.growth.${stamp}@example.com`;
const password = 'Quiet-dawn24';
const day = today();
const yesterday = shiftDay(day, -1);
const byName = (items: ListItem[], name: string) => items.find((i) => i.name === name)!;

beforeAll(async () => {
  __setAdapterForTests(adapter);
  setSessionExpiredHandler(null);
  await authApi.register(email, password);
  const res = await authApi.verifyEmail(email, latestOtp(email, 'EMAIL_VERIFICATION'));
  await tokenStore.set(res.tokens);
  await usersApi.onboard({ displayName: 'Growth tester', age: 30, city: 'Pune', country: 'India', latitude: 18.52, longitude: 73.86 });
});

describe('Growth › Study against the real API', () => {
  it('reads the subjects and ways of study, then logs, edits and clears a study log', async () => {
    const subjects = await growthApi.studySubjects();
    const modes = await growthApi.studyModes();
    expect(subjects.length).toBeGreaterThan(0);
    expect(modes.length).toBeGreaterThan(0);
    const [subject] = subjects;
    const [mode, otherMode = mode] = modes;
    const vars = { date: day, notes: null, subjectId: subject.id, subjectName: subject.name, studyModeId: mode.id, studyModeName: mode.name, durationMins: 45 };

    const log = await send<typeof vars, StudyLog>(studyMutations.create, vars);
    expect(log).toMatchObject({ subjectId: subject.id, studyModeId: mode.id, durationMins: 45 });

    await send(studyMutations.update, { ...vars, id: log.id, prevDate: day, date: yesterday, studyModeId: otherMode.id, durationMins: 90, notes: 'Chapter two' });
    const listed = await readAll(growthApi.studyLogs, { startDate: yesterday, endDate: day });
    expect(listed).toEqual([expect.objectContaining({ id: log.id, durationMins: 90, notes: 'Chapter two', studyModeId: otherMode.id, date: expect.stringMatching(new RegExp(`^${yesterday}`)) })]);
    expect(listed[0].subject).toMatchObject({ name: subject.name });

    // Out of range: the sheet keeps Save off, the API agrees (a body that fails validation is a 422)
    expect(await fails(send(studyMutations.create, { ...vars, durationMins: 1441 }))).toMatchObject({ status: 422, code: 'VALIDATION_ERROR' });

    await send(studyMutations.clear, { id: log.id, date: yesterday });
    await expect(readAll(growthApi.studyLogs, { startDate: yesterday, endDate: day })).resolves.toEqual([]);
  });
});

describe('Growth › Lists: in use is archived, and the name brings it back', () => {
  it('adds an activity, refuses to delete it once used, and adding the archived name unarchives it', async () => {
    const name = `Rowing ${stamp}`;
    const added = await send<{ list: 'fitness-activities'; name: string }, ListItem>(addGrowthListItem, { list: 'fitness-activities', name });
    expect(added).toMatchObject({ name, isDefault: false });

    const move = { date: day, notes: null, fitnessActivityId: added.id, activityName: name, intensity: null, quantity: 20, quantityUnit: 'minutes' as const };
    const log = await send<typeof move, FitnessLog>(moveMutations.create, move);

    const inUse = await fails(api.delete(`/customization/fitness-activities/${added.id}` as never));
    expect(inUse).toMatchObject({ status: 409, code: 'ITEM_IN_USE', details: { usageCount: 1, canArchive: true } });
    await api.post(`/customization/fitness-activities/${added.id}/archive` as never);
    expect((await growthApi.fitnessActivities()).some((a) => a.id === added.id)).toBe(false);
    expect(byName(await growthApi.fitnessActivities(true), name)).toMatchObject({ archivedAt: expect.any(String) });

    // An archived item can't be logged with (archived on another device, say)
    const archivedError = await fails(send(moveMutations.create, move));
    expect(archivedError).toMatchObject({ status: 422, code: 'ITEM_ARCHIVED', details: { field: 'fitnessActivityId', id: added.id } });
    // The log's conflict handler brings the activity back and sends the log again
    const resent = await resolveConflict<typeof move, FitnessLog>(moveMutations.create, move, archivedError);
    expect(resent).toMatchObject({ fitnessActivityId: added.id, quantity: 20 });
    expect(byName(await growthApi.fitnessActivities(), name)).toMatchObject({ archivedAt: null });
    await send(moveMutations.clear, { id: resent.id, date: day });
    await api.post(`/customization/fitness-activities/${added.id}/archive` as never);

    // Adding the same name (other case): 409, and the handler unarchives theirs
    const again = { list: 'fitness-activities' as const, name: name.toUpperCase() };
    const conflict = await fails(send(addGrowthListItem, again));
    expect(conflict).toMatchObject({ status: 409 });
    const back = await resolveConflict<typeof again, ListItem>(addGrowthListItem, again, conflict);
    expect(back).toMatchObject({ id: added.id });
    expect(byName(await growthApi.fitnessActivities(), name)).toMatchObject({ id: added.id, archivedAt: null });

    // A name already in the list (added on another device) is used as it is
    const live = await fails(send(addGrowthListItem, again));
    await expect(resolveConflict(addGrowthListItem, again, live)).resolves.toMatchObject({ id: added.id });

    await send(moveMutations.clear, { id: log.id, date: day });
  });
});

describe('Growth › Skills against the real API', () => {
  it('adds a skill with topics and an entry, marks a topic covered, renames, and removes only when unused', async () => {
    const name = `Arabic ${stamp}`;
    const skill = await send<{ name: string }, { id: string; name: string }>(createSkill, { name });
    expect(skill).toMatchObject({ name });

    const verbs = await send<{ skillId: string; name: string; isPending: boolean }, SkillTopic>(createTopic, { skillId: skill.id, name: 'Verb forms', isPending: true });
    const reading = await send<{ skillId: string; name: string; isPending: boolean }, SkillTopic>(createTopic, { skillId: skill.id, name: 'Reading', isPending: true });
    expect(verbs).toMatchObject({ skillId: skill.id, isPending: true });

    // GR-Topic: covered, then renamed, each a PATCH of that field only
    await send(updateTopic, { skillId: skill.id, id: verbs.id, isPending: false });
    await send(updateTopic, { skillId: skill.id, id: reading.id, name: 'Reading without vowels' });
    const topics = await growthApi.topics(skill.id);
    expect(topics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: verbs.id, name: 'Verb forms', isPending: false }),
        expect.objectContaining({ id: reading.id, name: 'Reading without vowels', isPending: true }),
      ])
    );

    // A topic name already in this skill: 409, and the handler uses that one
    const dup = { skillId: skill.id, name: 'reading WITHOUT vowels', isPending: true };
    const dupError = await fails(send(createTopic, dup));
    expect(dupError).toMatchObject({ status: 409 });
    await expect(resolveConflict(createTopic, dup, dupError)).resolves.toMatchObject({ id: reading.id });

    // How it's gone: an entry, edited, then cleared
    const entry = { date: day, notes: null, skillId: skill.id, skillName: name, skillTopicId: verbs.id, skillTopicName: 'Verb forms', progress: 50 };
    const log = await send<typeof entry, SkillProgressLog>(progressMutations.create, entry);
    expect(log).toMatchObject({ skillId: skill.id, skillTopicId: verbs.id, progress: 50 });
    await send(progressMutations.update, { ...entry, id: log.id, prevDate: day, skillTopicId: null, skillTopicName: null, progress: 75, notes: 'Getting easier' });
    const logs = await readAll(growthApi.skillLogs);
    expect(logs).toEqual([expect.objectContaining({ id: log.id, progress: 75, skillTopicId: null, notes: 'Getting easier' })]);

    // In use: the skill can't go, and says so
    expect((await growthApi.skills()).find((s) => s.id === skill.id)).toMatchObject({ usageCount: 1 });
    expect(await fails(send(removeSkill, { id: skill.id }))).toMatchObject({ status: 409, code: 'ITEM_IN_USE' });

    await send(renameSkill, { id: skill.id, name: `Classical Arabic ${stamp}` });
    expect((await readAll(growthApi.skillLogs))[0].skill).toMatchObject({ name: `Classical Arabic ${stamp}` });

    // An unused topic can go
    await send(removeTopic, { skillId: skill.id, id: reading.id });
    expect((await growthApi.topics(skill.id)).map((t) => t.id)).toEqual([verbs.id]);

    await send(progressMutations.clear, { id: log.id, date: day });
    await send(removeSkill, { id: skill.id });
    expect((await growthApi.skills(true)).some((s) => s.id === skill.id)).toBe(false);
  });

  it('a skill or topic with entries is archived, not removed, and its entries keep its name', async () => {
    const name = `Tajweed ${stamp}`;
    const skill = await send<{ name: string }, { id: string; name: string }>(createSkill, { name });
    const topic = await send<{ skillId: string; name: string; isPending: boolean }, SkillTopic>(createTopic, { skillId: skill.id, name: 'Madd', isPending: true });
    const entry = { date: day, notes: null, skillId: skill.id, skillName: name, skillTopicId: topic.id, skillTopicName: 'Madd', progress: 25 };
    const log = await send<typeof entry, SkillProgressLog>(progressMutations.create, entry);

    // Remove a topic in use (logged on another device): the handler archives it instead
    const topicInUse = await fails(send(removeTopic, { skillId: skill.id, id: topic.id }));
    expect(topicInUse).toMatchObject({ status: 409, code: 'ITEM_IN_USE', details: { usageCount: 1, canArchive: true } });
    await resolveConflict(removeTopic, { skillId: skill.id, id: topic.id }, topicInUse);
    expect(await growthApi.topics(skill.id)).toEqual([]);
    expect(await growthApi.topics(skill.id, true)).toEqual([expect.objectContaining({ id: topic.id, archivedAt: expect.any(String) })]);
    const [kept] = (await readAll(growthApi.skillLogs)).filter((l) => l.id === log.id);
    expect(kept!.skillTopic).toMatchObject({ name: 'Madd' });
    // Undo
    await send(unarchiveTopic, { skillId: skill.id, id: topic.id });
    expect(await growthApi.topics(skill.id)).toEqual([expect.objectContaining({ id: topic.id, archivedAt: null })]);
    await send(archiveTopic, { skillId: skill.id, id: topic.id, at: new Date().toISOString() });
    expect(await growthApi.topics(skill.id)).toEqual([]);

    // The skill: Archive from the sheet, or a remove the server refuses
    await send(archiveSkill, { id: skill.id, at: new Date().toISOString() });
    expect((await growthApi.skills()).some((s) => s.id === skill.id)).toBe(false);
    await send(unarchiveSkill, { id: skill.id });
    const skillInUse = await fails(send(removeSkill, { id: skill.id }));
    expect(skillInUse).toMatchObject({ status: 409, code: 'ITEM_IN_USE', details: { canArchive: true } });
    await resolveConflict(removeSkill, { id: skill.id }, skillInUse);
    expect((await growthApi.skills()).some((s) => s.id === skill.id)).toBe(false);
    expect((await growthApi.skills(true)).find((s) => s.id === skill.id)).toMatchObject({ archivedAt: expect.any(String) });
    expect((await readAll(growthApi.skillLogs)).find((l) => l.id === log.id)!.skill).toMatchObject({ name });
    // Removed again while archived: nothing more to do
    const again = await fails(send(removeSkill, { id: skill.id }));
    expect(again).toMatchObject({ status: 409, details: { canArchive: false } });
    expect(await removeSkill.onConflict!(again, { request: removeSkill.request({ id: skill.id }, { clientId: 'e2e' }), vars: { id: skill.id } })).toBe('resolved');

    // A new entry on the archived skill (made offline before it was archived): the handler brings it back
    const late = { ...entry, skillTopicId: null, skillTopicName: null, progress: 50 };
    const lateError = await fails(send(progressMutations.create, late));
    expect(lateError).toMatchObject({ status: 422, code: 'ITEM_ARCHIVED', details: { field: 'skillId', id: skill.id } });
    const lateLog = await resolveConflict<typeof late, SkillProgressLog>(progressMutations.create, late, lateError);
    expect(lateLog).toMatchObject({ skillId: skill.id, progress: 50 });
    expect((await growthApi.skills()).find((s) => s.id === skill.id)).toMatchObject({ archivedAt: null });
  });

  it('adding the name of an archived skill brings it back', async () => {
    const name = `Calligraphy ${stamp}`;
    const skill = await send<{ name: string }, { id: string }>(createSkill, { name });
    await api.post(`/customization/skills/${skill.id}/archive` as never);
    const conflict = await fails(send(createSkill, { name: name.toLowerCase() }));
    expect(conflict).toMatchObject({ status: 409 });
    await expect(resolveConflict(createSkill, { name: name.toLowerCase() }, conflict)).resolves.toMatchObject({ id: skill.id });
    expect((await growthApi.skills()).find((s) => s.id === skill.id)).toMatchObject({ archivedAt: null });

    // And straight from the add sheet (it saw the archived match)
    await api.post(`/customization/skills/${skill.id}/archive` as never);
    await send(unarchiveSkill, { id: skill.id });
    expect((await growthApi.skills()).some((s) => s.id === skill.id)).toBe(true);
  });
});

describe('Growth › Health against the real API', () => {
  const twoDaysAgo = shiftDay(day, -2);
  const threeDaysAgo = shiftDay(day, -3);

  it('logs, edits and clears a night; refuses a backwards night, one over 24 hours and an overlap', async () => {
    const before = (await growthApi.sleepLogs({ limit: 1 })).total;
    const night = { date: twoDaysAgo, notes: null, bedtime: `${threeDaysAgo}T22:30:00.000Z`, wakeupTime: `${twoDaysAgo}T05:30:00.000Z`, sleepQuality: 4 };
    const log = await send<typeof night, SleepLog>(sleepMutations.create, night);
    expect(log).toMatchObject({ sleepQuality: 4, bedtime: night.bedtime, wakeupTime: night.wakeupTime });
    expect((await growthApi.sleepLogs({ limit: 1 })).total).toBe(before + 1);

    expect(await fails(send(sleepMutations.create, { ...night, date: day, bedtime: `${day}T05:00:00.000Z`, wakeupTime: `${day}T04:00:00.000Z` }))).toMatchObject({ status: 400 });
    expect(await fails(send(sleepMutations.create, { ...night, date: day, bedtime: `${yesterday}T01:00:00.000Z`, wakeupTime: `${day}T02:00:00.000Z` }))).toMatchObject({ status: 400 });
    expect(await fails(send(sleepMutations.create, { ...night, bedtime: `${twoDaysAgo}T01:00:00.000Z`, wakeupTime: `${twoDaysAgo}T07:00:00.000Z` }))).toMatchObject({
      status: 409,
      code: 'SLEEP_OVERLAP',
    });

    await send(sleepMutations.update, { ...night, id: log.id, prevDate: twoDaysAgo, wakeupTime: `${twoDaysAgo}T06:10:00.000Z`, sleepQuality: null, notes: 'Woke for Fajr' });
    const [saved] = await readAll(growthApi.sleepLogs, { startDate: twoDaysAgo, endDate: twoDaysAgo });
    expect(saved).toMatchObject({ id: log.id, wakeupTime: `${twoDaysAgo}T06:10:00.000Z`, sleepQuality: null, notes: 'Woke for Fajr' });

    await send(sleepMutations.clear, { id: log.id, date: twoDaysAgo });
    expect((await growthApi.sleepLogs({ limit: 1 })).total).toBe(before);
  });

  it('logs movement with how hard it felt and a unit, edits it and clears it', async () => {
    const intensities = await growthApi.fitnessIntensities();
    expect(intensities.map((i) => i.name)).toEqual(expect.arrayContaining(['LOW', 'MEDIUM', 'HIGH']));
    const [activity] = await growthApi.fitnessActivities();
    const hard = intensities.find((i) => i.name === 'HIGH')!;
    const move = { date: day, notes: null, fitnessActivityId: activity.id, activityName: activity.name, intensity: hard, quantity: 5, quantityUnit: 'km' as const };
    const log = await send<typeof move, FitnessLog>(moveMutations.create, move);
    expect(log).toMatchObject({ fitnessIntensityId: hard.id, quantity: 5, quantityUnit: 'km' });

    expect(await fails(send(moveMutations.create, { ...move, quantity: 0 }))).toMatchObject({ status: 422, code: 'VALIDATION_ERROR' });

    await send(moveMutations.update, { ...move, id: log.id, prevDate: day, intensity: null, quantity: 40, quantityUnit: 'minutes' });
    const [saved] = await readAll(growthApi.fitnessLogs, { startDate: day, endDate: day });
    expect(saved).toMatchObject({ id: log.id, fitnessIntensityId: null, quantity: 40, quantityUnit: 'minutes' });
    expect(saved.fitnessActivity).toMatchObject({ name: activity.name });

    await send(moveMutations.clear, { id: log.id, date: day });
    await expect(readAll(growthApi.fitnessLogs, { startDate: day, endDate: day })).resolves.toEqual([]);
  });

  it('logs food with a free-text amount, edits it and clears it', async () => {
    const [food] = await growthApi.nutritionFoods();
    const vars = { date: day, notes: null, nutritionFoodId: food.id, foodName: food.name, quantity: '3 pieces' };
    const log = await send<typeof vars, NutritionLog>(foodMutations.create, vars);
    expect(log).toMatchObject({ nutritionFoodId: food.id, quantity: '3 pieces' });
    await send(foodMutations.update, { ...vars, id: log.id, prevDate: day, quantity: null, notes: 'With water' });
    const [saved] = await readAll(growthApi.nutritionLogs, { startDate: day, endDate: day });
    expect(saved).toMatchObject({ id: log.id, quantity: null, notes: 'With water' });
    expect(await fails(send(foodMutations.create, { ...vars, quantity: 'x'.repeat(51) }))).toMatchObject({ status: 422, code: 'VALIDATION_ERROR' });
    await send(foodMutations.clear, { id: log.id, date: day });
    await expect(readAll(growthApi.nutritionLogs, { startDate: day, endDate: day })).resolves.toEqual([]);
  });

  it('logs several fitrah practices at once by id, changes them and clears the log', async () => {
    const practices = await growthApi.fitrahPractices();
    expect(practices.length).toBeGreaterThan(1);
    const [a, b] = practices;
    const vars = { date: day, notes: null, practices: [a, b].map((p) => ({ id: p.id, name: p.name })) };
    const log = await send<typeof vars, FitrahLog>(fitrahMutations.create, vars);
    expect(log.practices.map((p) => p.practice.id).sort()).toEqual([a.id, b.id].sort());

    expect(await fails(send(fitrahMutations.create, { ...vars, practices: [] }))).toMatchObject({ status: 422, code: 'VALIDATION_ERROR' });

    await send(fitrahMutations.update, { ...vars, id: log.id, prevDate: day, practices: [{ id: b.id, name: b.name }] });
    const [saved] = await readAll(growthApi.fitrahLogs, { startDate: day, endDate: day });
    expect(saved.practices.map((p) => p.practice.name)).toEqual([b.name]);

    await send(fitrahMutations.clear, { id: log.id, date: day });
    await expect(readAll(growthApi.fitrahLogs, { startDate: day, endDate: day })).resolves.toEqual([]);
  });
});
