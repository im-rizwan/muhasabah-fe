import {
  growthApi,
  skillKeys,
  studyKeys,
  type Skill,
  type SkillProgressLog,
  type SkillTopic,
  type StudyLog,
} from '@/api/growth';
import { write } from '@/api/endpoint';
import { defineOfflineMutation } from '@/sync';
import { defineLogMutations, listItemRef, onArray, type ItemRef, type LogVarsBase } from '../shared/logMutations';
import { archiveWhenInUse, sameName } from '../shared/mutations';

/** The skill and topic writes used in more than one place, typed by the spec. */
const skillWrites = {
  archive: (id: string) => write('POST /customization/skills/{id}/archive', { path: { id } }),
  unarchive: (id: string) => write('POST /customization/skills/{id}/unarchive', { path: { id } }),
};
const topicWrites = {
  archive: (skillId: string, topicId: string) => write('POST /customization/skills/{skillId}/topics/{topicId}/archive', { path: { skillId, topicId } }),
  unarchive: (skillId: string, topicId: string) =>
    write('POST /customization/skills/{skillId}/topics/{topicId}/unarchive', { path: { skillId, topicId } }),
};

// ── Study ──────────────────────────────────────────────────────────────────────

export interface StudyVars extends LogVarsBase {
  subjectId: string;
  subjectName: string;
  studyModeId: string;
  studyModeName: string;
  durationMins: number;
}

const studyRow = (v: StudyVars, id: string): StudyLog => ({
  id,
  subjectId: v.subjectId,
  subject: { id: v.subjectId, name: v.subjectName, isDefault: false },
  studyModeId: v.studyModeId,
  studyMode: { id: v.studyModeId, name: v.studyModeName, isDefault: false },
  durationMins: v.durationMins,
  date: `${v.date}T00:00:00.000Z`,
  notes: v.notes,
});

/** GR-Log-study, GR-Study-edit: log, edit and clear a study log. */
export const studyMutations = defineLogMutations<StudyVars, StudyLog, '/tracking/islamic-study'>({
  key: 'growth.study',
  path: '/tracking/islamic-study',
  listKey: studyKeys.recent,
  createBody: (v) => ({ subjectId: v.subjectId, studyModeId: v.studyModeId, durationMins: v.durationMins }),
  updateBody: (v) => ({ subjectId: v.subjectId, studyModeId: v.studyModeId, durationMins: v.durationMins }),
  row: studyRow,
  items: (v) => [listItemRef('islamic-study-subjects', v.subjectId), listItemRef('study-modes', v.studyModeId)],
});

// ── Skill progress ("How it's gone") ────────────────────────────────────────────

export interface ProgressVars extends LogVarsBase {
  skillId: string;
  skillName: string;
  skillTopicId: string | null;
  skillTopicName: string | null;
  progress: number;
}

const progressRow = (v: ProgressVars, id: string): SkillProgressLog => ({
  id,
  skillId: v.skillId,
  skill: { id: v.skillId, name: v.skillName },
  skillTopicId: v.skillTopicId,
  skillTopic: v.skillTopicId ? { id: v.skillTopicId, skillId: v.skillId, name: v.skillTopicName ?? '', isPending: true } : null,
  progress: v.progress,
  date: `${v.date}T00:00:00.000Z`,
  notes: v.notes,
});

/**
 * GR-Skill-log, GR-Skill-log-edit. The skill's usageCount (entries) changes
 * with every create and clear, so the skills list is refreshed too. The skill
 * and topic ids are in the body, so the outbox keeps an entry behind a held
 * write to either (ARCHITECTURE, Ordering).
 */
export const progressMutations = defineLogMutations<ProgressVars, SkillProgressLog, '/tracking/skills'>({
  key: 'growth.skillProgress',
  path: '/tracking/skills',
  listKey: skillKeys.progress,
  createBody: (v) => ({ skillId: v.skillId, skillTopicId: v.skillTopicId ?? undefined, progress: v.progress }),
  updateBody: (v) => ({ skillId: v.skillId, skillTopicId: v.skillTopicId, progress: v.progress }),
  row: progressRow,
  alsoInvalidate: [skillKeys.list],
  items: (v) => {
    const refs: ItemRef[] = [{ id: v.skillId, unarchive: skillWrites.unarchive(v.skillId), listKey: skillKeys.list, read: () => growthApi.skills(true) }];
    if (v.skillTopicId) {
      refs.push({
        id: v.skillTopicId,
        unarchive: topicWrites.unarchive(v.skillId, v.skillTopicId),
        listKey: skillKeys.topics(v.skillId),
        read: () => growthApi.topics(v.skillId, true),
      });
    }
    return refs;
  },
});

// ── Skills ─────────────────────────────────────────────────────────────────────

export interface SkillVars {
  name: string;
}

/** GR-Skill-add: the skill itself (its topics and first entry are written after it, under its local id). */
export const createSkill = defineOfflineMutation<SkillVars, Skill>({
  key: 'growth.skill.create',
  request: (v, ctx) => ({ ...write('POST /customization/skills', { body: { name: v.name } }), clientId: ctx.clientId }),
  optimistic: [
    {
      queryKey: () => skillKeys.list,
      update: (old, v, ctx) =>
        onArray<Skill>(old, (list) => {
          const others = list.filter((s) => s.id !== ctx.clientId && !(sameName(s.name, v.name) && !s.archivedAt));
          return [...others, { id: ctx.clientId, name: v.name, archivedAt: null, usageCount: 0 }];
        }),
    },
  ],
  invalidate: () => [skillKeys.list],
  // 409: the name is taken. An archived skill of theirs comes back; one made on another device is used as it is.
  onConflict: async (error, { vars }) => {
    if (error.status !== 409) return null;
    const found = (await growthApi.skills(true)).find((s) => sameName(s.name, vars.name));
    if (!found) return null;
    if (found.archivedAt) return skillWrites.unarchive(found.id);
    return { resolved: true, data: found };
  },
});

/** Brings back an archived skill (a skill added under the name of one they archived). */
export const unarchiveSkill = defineOfflineMutation<{ id: string }, Skill>({
  key: 'growth.skill.unarchive',
  request: (v) => skillWrites.unarchive(v.id),
  optimistic: [
    {
      queryKey: () => skillKeys.list,
      update: (old, v) => onArray<Skill>(old, (list) => list.map((s) => (s.id === v.id ? { ...s, archivedAt: null } : s))),
    },
  ],
  invalidate: () => [skillKeys.list],
});

export const renameSkill = defineOfflineMutation<{ id: string; name: string }, Skill>({
  key: 'growth.skill.rename',
  request: (v) => write('PUT /customization/skills/{id}', { path: { id: v.id }, body: { name: v.name } }),
  optimistic: [
    {
      queryKey: () => skillKeys.list,
      update: (old, v) => onArray<Skill>(old, (list) => list.map((s) => (s.id === v.id ? { ...s, name: v.name } : s))),
    },
    {
      queryKey: () => skillKeys.progress,
      update: (old, v) =>
        onArray<SkillProgressLog>(old, (list) => list.map((l) => (l.skillId === v.id ? { ...l, skill: { id: v.id, name: v.name } } : l))),
    },
  ],
  invalidate: () => [skillKeys.list, skillKeys.progress],
});

/** Only a skill with no entries is deleted; one with entries is archived (the sheet offers Archive; a 409 does it too). */
export const removeSkill = defineOfflineMutation<{ id: string }>({
  key: 'growth.skill.remove',
  request: (v) => write('DELETE /customization/skills/{id}', { path: { id: v.id } }),
  optimistic: [{ queryKey: () => skillKeys.list, update: (old, v) => onArray<Skill>(old, (list) => list.filter((s) => s.id !== v.id)) }],
  invalidate: () => [skillKeys.list],
  onConflict: (error, { vars }) => archiveWhenInUse(skillWrites.archive(vars.id))(error),
});

export interface ArchiveVars {
  id: string;
  /** When it was archived (shown until the server's own time comes back). */
  at: string;
}

/**
 * Archives a skill: it leaves Skills and the pickers, and its entries keep it
 * (PLAN: an item in use is archived, not deleted). Undo is unarchiveSkill.
 */
export const archiveSkill = defineOfflineMutation<ArchiveVars, Skill>({
  key: 'growth.skill.archive',
  request: (v) => skillWrites.archive(v.id),
  optimistic: [
    {
      queryKey: () => skillKeys.list,
      update: (old, v) => onArray<Skill>(old, (list) => list.map((s) => (s.id === v.id ? { ...s, archivedAt: s.archivedAt ?? v.at } : s))),
    },
  ],
  invalidate: () => [skillKeys.list],
});

// ── Topics ─────────────────────────────────────────────────────────────────────

export interface TopicVars {
  skillId: string;
  name: string;
  isPending: boolean;
}

/** A topic, added with the skill (GR-Skill-add) or on its own (Add a topic). */
export const createTopic = defineOfflineMutation<TopicVars, SkillTopic>({
  key: 'growth.topic.create',
  request: (v, ctx) => ({ ...write('POST /customization/skills/{skillId}/topics', { path: { skillId: v.skillId }, body: { name: v.name } }), clientId: ctx.clientId }),
  optimistic: [
    {
      queryKey: (v) => skillKeys.topics(v.skillId),
      update: (old, v, ctx) =>
        onArray<SkillTopic>(old ?? [], (list) => {
          const others = list.filter((t) => t.id !== ctx.clientId && !(sameName(t.name, v.name) && !t.archivedAt));
          return [...others, { id: ctx.clientId, skillId: v.skillId, name: v.name, isPending: v.isPending, archivedAt: null, usageCount: 0 }];
        }),
    },
  ],
  invalidate: (v) => [skillKeys.topics(v.skillId)],
  onConflict: async (error, { vars }) => {
    if (error.status !== 409) return null;
    const found = (await growthApi.topics(vars.skillId, true)).find((t) => sameName(t.name, vars.name));
    if (!found) return null;
    if (found.archivedAt) return topicWrites.unarchive(vars.skillId, found.id);
    return { resolved: true, data: found };
  },
});

/** GR-Topic: where it stands (To learn, Covered) and its name. */
export const updateTopic = defineOfflineMutation<{ skillId: string; id: string; name?: string; isPending?: boolean }, SkillTopic>({
  key: 'growth.topic.update',
  request: (v) =>
    write('PATCH /customization/skills/{skillId}/topics/{topicId}', {
      path: { skillId: v.skillId, topicId: v.id },
      body: { ...(v.name !== undefined ? { name: v.name } : {}), ...(v.isPending !== undefined ? { isPending: v.isPending } : {}) },
    }),
  optimistic: [
    {
      queryKey: (v) => skillKeys.topics(v.skillId),
      update: (old, v) =>
        onArray<SkillTopic>(old, (list) =>
          list.map((t) => (t.id === v.id ? { ...t, ...(v.name !== undefined ? { name: v.name } : {}), ...(v.isPending !== undefined ? { isPending: v.isPending } : {}) } : t))
        ),
    },
  ],
  invalidate: (v) => [skillKeys.topics(v.skillId), skillKeys.progress],
});

export const removeTopic = defineOfflineMutation<{ skillId: string; id: string }>({
  key: 'growth.topic.remove',
  request: (v) => write('DELETE /customization/skills/{skillId}/topics/{topicId}', { path: { skillId: v.skillId, topicId: v.id } }),
  optimistic: [
    { queryKey: (v) => skillKeys.topics(v.skillId), update: (old, v) => onArray<SkillTopic>(old, (list) => list.filter((t) => t.id !== v.id)) },
  ],
  invalidate: (v) => [skillKeys.topics(v.skillId)],
  onConflict: (error, { vars }) => archiveWhenInUse(topicWrites.archive(vars.skillId, vars.id))(error),
});

/** Sets a topic's archivedAt (or clears it) in its skill's cached topics. */
function setTopicArchived(old: unknown, id: string, at: string | null): unknown {
  return onArray<SkillTopic>(old, (list) => list.map((t) => (t.id === id ? { ...t, archivedAt: at === null ? null : (t.archivedAt ?? at) } : t)));
}

/** Archives a topic with entries: it leaves the skill's topics and the topic picker; its entries keep its name. */
export const archiveTopic = defineOfflineMutation<ArchiveVars & { skillId: string }, SkillTopic>({
  key: 'growth.topic.archive',
  request: (v) => topicWrites.archive(v.skillId, v.id),
  optimistic: [{ queryKey: (v) => skillKeys.topics(v.skillId), update: (old, v) => setTopicArchived(old, v.id, v.at) }],
  invalidate: (v) => [skillKeys.topics(v.skillId)],
});

/** Undo of archiveTopic. */
export const unarchiveTopic = defineOfflineMutation<{ skillId: string; id: string }, SkillTopic>({
  key: 'growth.topic.unarchive',
  request: (v) => topicWrites.unarchive(v.skillId, v.id),
  optimistic: [{ queryKey: (v) => skillKeys.topics(v.skillId), update: (old, v) => setTopicArchived(old, v.id, null) }],
  invalidate: (v) => [skillKeys.topics(v.skillId)],
});

