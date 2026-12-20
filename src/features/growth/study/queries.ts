import { useQueries, useQuery } from '@tanstack/react-query';
import {
  growthApi,
  growthListKeys,
  readAll,
  readGrowthList,
  skillKeys,
  studyKeys,
  type GrowthListName,
  type SkillTopic,
} from '@/api/growth';
import { oldestLogDay, today } from '@/features/shared/dates';

/** The past year of study logs, newest first (a log can't be older than that). */
export function useStudyLogs() {
  return useQuery({
    queryKey: studyKeys.recent,
    queryFn: () => readAll(growthApi.studyLogs, { startDate: oldestLogDay(), endDate: today() }),
  });
}

/** One of the person's lists as the chips show it (archived left out). */
export function useGrowthList(list: GrowthListName, enabled = true) {
  return useQuery({ queryKey: growthListKeys.list(list), queryFn: () => readGrowthList(list), enabled });
}

/** The skills, archived ones included: the list shows the others, the add sheet checks names against all. */
export function useSkills() {
  return useQuery({ queryKey: skillKeys.list, queryFn: () => growthApi.skills(true) });
}

/** Every "how it's going" entry, newest first: a self check now and then, so one short list. */
export function useSkillProgress() {
  return useQuery({ queryKey: skillKeys.progress, queryFn: () => readAll(growthApi.skillLogs) });
}

/** One skill's topics, archived ones included (the add sheet brings an archived name back). */
export function useTopics(skillId: string | undefined) {
  return useQuery({
    queryKey: skillKeys.topics(skillId ?? ''),
    queryFn: () => growthApi.topics(skillId!, true),
    enabled: !!skillId && !skillId.startsWith('local-'),
  });
}

/** The topics of every skill on the list, for "3 of 8 topics covered". */
export function useAllTopics(skillIds: string[]) {
  return useQueries({
    queries: skillIds.map((id) => ({
      queryKey: skillKeys.topics(id),
      queryFn: () => growthApi.topics(id, true),
      enabled: !id.startsWith('local-'),
    })),
    combine: (results) => {
      const byId = new Map<string, SkillTopic[]>();
      results.forEach((r, i) => {
        if (r.data) byId.set(skillIds[i]!, r.data);
      });
      return byId;
    },
  });
}
