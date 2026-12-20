import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Text } from '@/components/ui/Text';
import { useOfflineMutation } from '@/sync';
import { haptics } from '@/utils/haptics';
import type { GrowthSectionProps } from '../../sections';
import { today } from '@/features/shared/dates';
import { LoadError } from '@/features/shared/LoadError';
import { SectionSkeleton } from '@/features/shared/SectionSkeleton';
import { retryLoad, sectionLoad } from '@/features/shared/sectionLoad';
import { useDelayed } from '@/features/shared/useDelayed';
import { createSkill, createTopic, progressMutations, unarchiveSkill } from '../mutations';
import { useAllTopics, useSkillProgress, useSkills } from '../queries';
import { entriesOf, levelByValue, shownSkills, skillSubtitle } from '../skills';
import { AddSkillSheet, type NewSkill } from './AddSkillSheet';

export const skillHref = (id: string) => `/growth/skill/${id}` as const;

/**
 * Adds a skill with its topics and where they are now (its first entry), all
 * through the outbox: the topics and the entry are queued behind the skill
 * under its local id. A name of theirs they archived comes back instead.
 */
export function useAddSkill() {
  const create = useOfflineMutation(createSkill);
  const unarchive = useOfflineMutation(unarchiveSkill);
  const topic = useOfflineMutation(createTopic);
  const progress = useOfflineMutation(progressMutations.create);
  return (s: NewSkill): string => {
    let id: string;
    if (s.archivedId) {
      id = s.archivedId;
      unarchive.mutate({ id }, { toast: null });
    } else {
      id = create.mutate({ name: s.name }, { toast: null }).clientId;
    }
    for (const name of s.topics) topic.mutate({ skillId: id, name, isPending: true }, { toast: null });
    progress.mutate(
      { skillId: id, skillName: s.name, skillTopicId: null, skillTopicName: null, progress: levelByValue(s.level).progress, date: today(), notes: null },
      { toast: { message: `${s.name} added` } }
    );
    return id;
  };
}

/**
 * Growth › Skills (GR-Skills, -empty, -loading): the skills they're building,
 * each with the word from its latest entry and its topics covered. No
 * built-ins: the list is only what they add.
 */
export function SkillsSection(_props: GrowthSectionProps) {
  const skills = useSkills();
  const progress = useSkillProgress();
  const list = useMemo(() => shownSkills(skills.data), [skills.data]);
  const topics = useAllTopics(list.map((s) => s.id));
  const add = useAddSkill();
  const [adding, setAdding] = useState(false);

  const loads = [skills, progress];
  const { pending, error: loadError } = sectionLoad(loads);
  const showSkeleton = useDelayed(pending);

  const sheet = (
    <AddSkillSheet
      visible={adding}
      skills={skills.data}
      onAdd={(s) => {
        setAdding(false);
        haptics.light();
        add(s);
      }}
      onClose={() => setAdding(false)}
    />
  );

  if (loadError) {
    // Offline on a cold start (or a failed load): a skill can still be added; a name
    // already taken resolves to that skill when it syncs (409)
    return (
      <>
        <LoadError what="your skills" error={loadError} onRetry={() => retryLoad(loads)} />
        <Button variant="secondary" size="lg" icon="plus" block onPress={() => setAdding(true)}>
          Add a skill
        </Button>
        {sheet}
      </>
    );
  }
  if (pending) return showSkeleton ? <SectionSkeleton rows={3} /> : null;

  if (list.length === 0) {
    return (
      <>
        <EmptyState icon="learn" title="What are you working on?">
          Arabic, Quran recitation, a trade, a sport. Add a skill, break it into topics if you like, and say how it’s going now and then.
        </EmptyState>
        <Button variant="primary" size="lg" icon="plus" block onPress={() => setAdding(true)}>
          Add a skill
        </Button>
        {sheet}
      </>
    );
  }

  return (
    <>
      <Text color="inkMuted">Skills you’re building, in your own words. Say how each one is going whenever you like.</Text>
      <ListGroup title="Your skills">
        {list.map((s) => (
          <ListRow
            key={s.id}
            icon="learn"
            title={s.name}
            subtitle={skillSubtitle(entriesOf(progress.data, s.id)[0], topics.get(s.id))}
            chevron
            onPress={() => router.push(skillHref(s.id))}
          />
        ))}
      </ListGroup>
      <Button variant="secondary" size="lg" icon="plus" block onPress={() => setAdding(true)}>
        Add a skill
      </Button>
      {sheet}
    </>
  );
}

