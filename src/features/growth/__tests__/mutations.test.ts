import { api } from '@/api/client';
import { ApiError } from '@/api/errors';
import { growthApi, healthKeys, skillKeys, studyKeys } from '@/api/growth';
import type { OfflineMutationDefinition, OptimisticUpdate } from '@/sync';
import { fitrahMutations, moveMutations, sleepMutations } from '../health/mutations';
import { addGrowthListItem } from '../shared/mutations';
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
  unarchiveTopic,
  updateTopic,
} from '../study/mutations';

jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

const ctx = { clientId: 'local-1' };
const k = (key: readonly unknown[]) => JSON.stringify(key);

/** Runs every optimistic update of a definition against a cache keyed by JSON of the query key. */
function applyAll<V>(def: OfflineMutationDefinition<V, any>, vars: V, cache: Record<string, unknown>): Record<string, unknown> {
  const next = { ...cache };
  for (const u of (def.optimistic ?? []) as OptimisticUpdate<V>[]) {
    const key = JSON.stringify(u.queryKey(vars));
    if (key in next) next[key] = u.update(next[key], vars, ctx);
  }
  return next;
}

afterEach(() => jest.restoreAllMocks());

const study = { subjectId: 's1', subjectName: 'Tafsir', studyModeId: 'm1', studyModeName: 'Book', durationMins: 45, date: '2026-12-14', notes: ' ' };

describe('study logs', () => {
  it('posts the log, shows it first and refreshes Today', () => {
    expect(studyMutations.create.request(study, ctx)).toEqual({
      method: 'POST',
      path: '/tracking/islamic-study',
      body: { subjectId: 's1', studyModeId: 'm1', durationMins: 45, date: '2026-12-14', notes: undefined },
      clientId: 'local-1',
    });
    const old = [{ id: 'a', subjectId: 's2', studyModeId: 'm1', durationMins: 30, date: '2026-12-12T00:00:00.000Z' }];
    const cache = applyAll(studyMutations.create, study, { [k(studyKeys.recent)]: old });
    const rows = cache[k(studyKeys.recent)] as { id: string }[];
    expect(rows.map((r) => r.id)).toEqual(['local-1', 'a']);
    // Idempotent
    expect(applyAll(studyMutations.create, study, cache)).toEqual(cache);
    expect(studyMutations.create.invalidate!(study)).toContainEqual(['tracking', 'summary', '2026-12-14']);
  });

  it('edits with a PUT that clears an emptied note, refreshing both days', () => {
    const vars = { ...study, id: 'a', prevDate: '2026-12-12' };
    expect(studyMutations.update.request(vars, ctx)).toMatchObject({ method: 'PUT', path: '/tracking/islamic-study/a', body: { notes: null, date: '2026-12-14' } });
    const keys = studyMutations.update.invalidate!(vars);
    expect(keys).toContainEqual(['tracking', 'summary', '2026-12-12']);
    expect(keys).toContainEqual(['tracking', 'summary', '2026-12-14']);
  });

  it('clears with a DELETE and leaves the list', () => {
    const cache = { [k(studyKeys.recent)]: [{ id: 'a', date: '2026-12-14' }] };
    expect(studyMutations.clear.request({ id: 'a', date: '2026-12-14' }, ctx)).toEqual({ method: 'DELETE', path: '/tracking/islamic-study/a' });
    expect(applyAll(studyMutations.clear, { id: 'a', date: '2026-12-14' }, cache)[k(studyKeys.recent)]).toEqual([]);
  });
});

describe('list items', () => {
  it('adds an item and brings back an archived one on a 409', async () => {
    const vars = { list: 'study-modes' as const, name: 'Podcast' };
    expect(addGrowthListItem.request(vars, ctx)).toMatchObject({ method: 'POST', path: '/customization/study-modes', body: { name: 'Podcast' } });
    jest.spyOn(growthApi, 'studyModes').mockResolvedValue([{ id: 'p', name: 'podcast', isDefault: false, archivedAt: '2026-12-01' }]);
    const err = new ApiError(409, 'CONFLICT', 'taken');
    await expect(addGrowthListItem.onConflict!(err, { request: addGrowthListItem.request(vars, ctx), vars })).resolves.toEqual({
      method: 'POST',
      path: '/customization/study-modes/p/unarchive',
    });
  });
});

describe('skills', () => {
  it('creates a skill and uses one made elsewhere on a 409', async () => {
    const cache = applyAll(createSkill, { name: 'Calligraphy' }, { [k(skillKeys.list)]: [] });
    expect(cache[k(skillKeys.list)]).toEqual([{ id: 'local-1', name: 'Calligraphy', archivedAt: null, usageCount: 0 }]);
    jest.spyOn(growthApi, 'skills').mockResolvedValue([{ id: 'srv', name: 'calligraphy' }]);
    const err = new ApiError(409, 'CONFLICT', 'taken');
    await expect(createSkill.onConflict!(err, { request: createSkill.request({ name: 'Calligraphy' }, ctx), vars: { name: 'Calligraphy' } })).resolves.toEqual({
      resolved: true,
      data: { id: 'srv', name: 'calligraphy' },
    });
  });

  it('adds topics under the skill, even one made on this device', () => {
    const vars = { skillId: 'local-9', name: 'Naskh script', isPending: true };
    expect(createTopic.request(vars, ctx)).toMatchObject({ method: 'POST', path: '/customization/skills/local-9/topics', body: { name: 'Naskh script' } });
    // Seeds the topics of a skill that has none cached yet
    const cache = applyAll(createTopic, vars, { [k(skillKeys.topics('local-9'))]: undefined });
    expect((cache[k(skillKeys.topics('local-9'))] as { name: string }[]).map((t) => t.name)).toEqual(['Naskh script']);
  });

  it('marks a topic covered with a PATCH of that field only', () => {
    expect(updateTopic.request({ skillId: 'k', id: 't', isPending: false }, ctx)).toEqual({
      method: 'PATCH',
      path: '/customization/skills/k/topics/t',
      body: { isPending: false },
    });
  });

  it('renames a skill on its entries too', () => {
    const cache = applyAll(renameSkill, { id: 'k', name: 'Arabic' }, {
      [k(skillKeys.list)]: [{ id: 'k', name: 'Arabic language' }],
      [k(skillKeys.progress)]: [{ id: 'e', skillId: 'k', skill: { id: 'k', name: 'Arabic language' }, date: '2026-12-12' }],
    });
    expect((cache[k(skillKeys.progress)] as { skill: { name: string } }[])[0]!.skill.name).toBe('Arabic');
  });

  it('says how it’s going, with the topic left out when there is none', () => {
    const vars = { skillId: 'k', skillName: 'Arabic', skillTopicId: null, skillTopicName: null, progress: 50, date: '2026-12-14', notes: null };
    expect(progressMutations.create.request(vars, ctx)).toMatchObject({ body: { skillId: 'k', skillTopicId: undefined, progress: 50 } });
    expect(progressMutations.update.request({ ...vars, id: 'e', prevDate: '2026-12-14' }, ctx)).toMatchObject({ body: { skillTopicId: null } });
    expect(progressMutations.create.invalidate!(vars)).toContainEqual(skillKeys.list);
  });
});

describe('health', () => {
  it('files a night under the wake-up day and refreshes the nights count', () => {
    const vars = { bedtime: '2026-12-13T23:10:00.000Z', wakeupTime: '2026-12-14T05:20:00.000Z', sleepQuality: null, date: '2026-12-14', notes: null };
    expect(sleepMutations.create.request(vars, ctx)).toMatchObject({
      method: 'POST',
      path: '/tracking/sleep',
      body: { bedtime: vars.bedtime, wakeupTime: vars.wakeupTime, sleepQuality: undefined, date: '2026-12-14' },
    });
    expect(sleepMutations.create.invalidate!(vars)).toContainEqual(healthKeys.nights);
  });

  it('logs movement with its intensity and unit', () => {
    const vars = {
      fitnessActivityId: 'w',
      activityName: 'Walking',
      intensity: { id: 'i2', name: 'MEDIUM', label: 'Medium', sortOrder: 2 },
      quantity: 30,
      quantityUnit: 'minutes' as const,
      date: '2026-12-14',
      notes: null,
    };
    expect(moveMutations.create.request(vars, ctx)).toMatchObject({
      body: { fitnessActivityId: 'w', fitnessIntensityId: 'i2', quantity: 30, quantityUnit: 'minutes' },
    });
    expect(moveMutations.update.request({ ...vars, intensity: null, id: 'f', prevDate: '2026-12-14' }, ctx)).toMatchObject({ body: { fitnessIntensityId: null } });
  });

  it('sends fitrah practices by id', () => {
    const vars = { practices: [{ id: 'p1', name: 'Miswak' }, { id: 'p2', name: 'Clipping nails' }], date: '2026-12-14', notes: null };
    expect(fitrahMutations.create.request(vars, ctx)).toMatchObject({ body: { practices: ['p1', 'p2'] } });
    const cache = applyAll(fitrahMutations.create, vars, { [k(healthKeys.fitrah)]: [] });
    expect((cache[k(healthKeys.fitrah)] as { practices: { practice: { name: string } }[] }[])[0]!.practices.map((p) => p.practice.name)).toEqual(['Miswak', 'Clipping nails']);
  });
});

describe('a log using an item archived elsewhere (422 ITEM_ARCHIVED, should-fix 6)', () => {
  const archivedError = (id: string, field: string) => new ApiError(422, 'ITEM_ARCHIVED', 'archived', null, { field, id });

  it('unarchives the item and sends the log again', async () => {
    const post = jest.spyOn(api, 'send').mockResolvedValue({});
    jest.spyOn(growthApi, 'studyModes').mockResolvedValue([{ id: 'm1', name: 'Book', isDefault: true }]);
    const request = studyMutations.create.request(study, ctx);
    const out = await studyMutations.create.onConflict!(archivedError('s1', 'subjectId'), { request, vars: study });
    expect(post.mock.calls).toEqual([[{ method: 'POST', path: '/customization/islamic-study-subjects/s1/unarchive' }]]);
    expect(out).toEqual({ method: 'POST', path: '/tracking/islamic-study', body: request.body });
  });

  it('brings back every archived practice of a fitrah log, so a second refusal can’t drop it', async () => {
    const post = jest.spyOn(api, 'send').mockResolvedValue({});
    jest.spyOn(growthApi, 'fitrahPractices').mockResolvedValue([
      { id: 'p1', name: 'Miswak', isDefault: true },
      { id: 'p8', name: 'Kohl', isDefault: false, archivedAt: '2026-12-15T10:00:00.000Z' },
      { id: 'p9', name: 'Oud', isDefault: false, archivedAt: '2026-12-15T10:00:00.000Z' },
    ]);
    const vars = { practices: [{ id: 'p1', name: 'Miswak' }, { id: 'p8', name: 'Kohl' }, { id: 'p9', name: 'Oud' }], date: '2026-12-14', notes: null };
    const request = fitrahMutations.create.request(vars, ctx);
    await expect(fitrahMutations.create.onConflict!(archivedError('p8', 'practices'), { request, vars })).resolves.toMatchObject({ method: 'POST' });
    expect(post.mock.calls.map((c) => c[0].path)).toEqual(['/customization/fitrah-practices/p8/unarchive', '/customization/fitrah-practices/p9/unarchive']);
  });

  it('unarchives a skill’s topic under its skill, also on an edit', async () => {
    const post = jest.spyOn(api, 'send').mockResolvedValue({});
    jest.spyOn(growthApi, 'skills').mockResolvedValue([{ id: 'k', name: 'Arabic' }]);
    const vars = { skillId: 'k', skillName: 'Arabic', skillTopicId: 't', skillTopicName: 'Nahw', progress: 50, date: '2026-12-14', notes: null, id: 'e', prevDate: '2026-12-14' };
    const request = progressMutations.update.request(vars, ctx);
    await expect(progressMutations.update.onConflict!(archivedError('t', 'skillTopicId'), { request, vars })).resolves.toMatchObject({ method: 'PUT', path: '/tracking/skills/e' });
    expect(post.mock.calls.map((c) => c[0].path)).toEqual(['/customization/skills/k/topics/t/unarchive']);
  });

  it('drops anything else, and lets a failed unarchive decide (thrown: kept or dropped by the outbox)', async () => {
    const vars = { fitnessActivityId: 'w', activityName: 'Walking', intensity: null, quantity: 30, quantityUnit: 'minutes' as const, date: '2026-12-14', notes: null };
    const request = moveMutations.create.request(vars, ctx);
    await expect(moveMutations.create.onConflict!(new ApiError(422, 'VALIDATION_ERROR', 'bad'), { request, vars })).resolves.toBeNull();
    const refused = new ApiError(404, 'NOT_FOUND', 'gone');
    jest.spyOn(api, 'send').mockRejectedValue(refused);
    await expect(moveMutations.create.onConflict!(archivedError('w', 'fitnessActivityId'), { request, vars })).rejects.toBe(refused);
  });
});

describe('archive, not delete (PLAN)', () => {
  it('a remove refused because entries use the skill or topic archives it instead', async () => {
    const inUse = (canArchive: boolean) => new ApiError(409, 'ITEM_IN_USE', 'in use', null, { usageCount: 2, canArchive });
    const skill = { id: 'k' };
    expect(await removeSkill.onConflict!(inUse(true), { request: removeSkill.request(skill, ctx), vars: skill })).toEqual({
      method: 'POST',
      path: '/customization/skills/k/archive',
    });
    // Already archived: it has left the list as asked
    expect(await removeSkill.onConflict!(inUse(false), { request: removeSkill.request(skill, ctx), vars: skill })).toBe('resolved');
    expect(await removeSkill.onConflict!(new ApiError(403, 'FORBIDDEN', 'no'), { request: removeSkill.request(skill, ctx), vars: skill })).toBeNull();
    const topic = { skillId: 'k', id: 't' };
    expect(await removeTopic.onConflict!(inUse(true), { request: removeTopic.request(topic, ctx), vars: topic })).toEqual({
      method: 'POST',
      path: '/customization/skills/k/topics/t/archive',
    });
  });

  it('archives and unarchives with the archive paths, hiding the item at once', () => {
    const at = '2026-12-17T09:00:00.000Z';
    expect(archiveSkill.request({ id: 'k', at }, ctx)).toEqual({ method: 'POST', path: '/customization/skills/k/archive' });
    const skills = applyAll(archiveSkill, { id: 'k', at }, { [k(skillKeys.list)]: [{ id: 'k', name: 'Arabic', archivedAt: null }] });
    expect(skills[k(skillKeys.list)]).toEqual([{ id: 'k', name: 'Arabic', archivedAt: at }]);
    expect(applyAll(archiveSkill, { id: 'k', at }, skills)).toEqual(skills);

    const vars = { skillId: 'k', id: 't', at };
    expect(archiveTopic.request(vars, ctx)).toEqual({ method: 'POST', path: '/customization/skills/k/topics/t/archive' });
    const topics = applyAll(archiveTopic, vars, { [k(skillKeys.topics('k'))]: [{ id: 't', skillId: 'k', name: 'Nahw', isPending: false }] });
    expect((topics[k(skillKeys.topics('k'))] as { archivedAt: string }[])[0]!.archivedAt).toBe(at);
    expect(unarchiveTopic.request({ skillId: 'k', id: 't' }, ctx)).toEqual({ method: 'POST', path: '/customization/skills/k/topics/t/unarchive' });
    const back = applyAll(unarchiveTopic, { skillId: 'k', id: 't' }, topics);
    expect((back[k(skillKeys.topics('k'))] as { archivedAt: string | null }[])[0]!.archivedAt).toBeNull();
  });
});
