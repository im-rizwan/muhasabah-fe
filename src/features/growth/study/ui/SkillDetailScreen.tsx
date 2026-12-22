import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { CheckRow } from '@/components/ui/CheckRow';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Text } from '@/components/ui/Text';
import { DiaryList } from '@/features/shared/DiaryList';
import { dayOf, type SkillProgressLog, type SkillTopic } from '@/api/growth';
import { goBackOr } from '@/features/navigation';
import { useOfflineMutation } from '@/sync';
import { makeStyles } from '@/theme';
import { ChoiceSheet } from '../../shared/ChoiceSheet';
import { groupByDay } from '../../shared/format';
import { today } from '@/features/shared/dates';
import { DayPickerSheet } from '@/features/shared/DayPickerSheet';
import { LoadError } from '@/features/shared/LoadError';
import { SectionSkeleton } from '@/features/shared/SectionSkeleton';
import { retryLoad, sectionLoad } from '@/features/shared/sectionLoad';
import { useDelayed } from '@/features/shared/useDelayed';
import { resolveId, useServerIds } from '../../shared/useServerIds';
import { useSheetFlow } from '@/features/shared/useSheetFlow';
import {
  archiveSkill,
  archiveTopic,
  createSkill,
  createTopic,
  progressMutations,
  removeSkill,
  removeTopic,
  renameSkill,
  unarchiveSkill,
  unarchiveTopic,
  updateTopic,
  type ProgressVars,
} from '../mutations';
import { useSkillProgress, useSkills, useTopics } from '../queries';
import { entriesOf, entrySubtitle, levelByValue, levelOf, shownTopicsOf, saidLine } from '../skills';
import { AddTopicSheet, NO_TOPIC, RenameSkillSheet, SkillLogSheet, TopicSheet, type ProgressDraft } from './SkillSheets';

type Sheets = 'log' | 'day' | 'topicPick' | 'topic' | 'addTopic' | 'rename';

const GROWTH_SKILLS = '/growth?section=skills' as const;

/**
 * Follows a skill made on this device to its server id once the create is
 * sent: the outbox swaps the id everywhere in the cache, so the screen does
 * too. Also when the create landed before the screen opened (a row tapped
 * while it still had its local id), through the outbox's id map.
 */
function useLiveId(param: string): string {
  const resolve = useServerIds();
  const id = resolve(param);
  useEffect(() => {
    if (id !== param) router.setParams({ id });
  }, [id, param]);
  return id;
}

function draftOf(l: SkillProgressLog, topics: SkillTopic[] | undefined): ProgressDraft {
  return {
    id: l.id,
    prevDate: dayOf(l.date),
    level: levelOf(l.progress).value,
    topicId: l.skillTopicId,
    topicName: l.skillTopicId ? (topics?.find((t) => t.id === l.skillTopicId)?.name ?? l.skillTopic?.name ?? null) : null,
    date: dayOf(l.date),
    notes: l.notes ?? '',
  };
}

/**
 * GR-Skill-detail: a skill's topics and how it's gone, with Say how it's going,
 * Add a topic and Rename or remove. A focused screen (no tab bar), back to Skills.
 */
export function SkillDetailScreen({ id: param }: { id: string }) {
  const styles = useStyles();
  const id = useLiveId(param);
  const flow = useSheetFlow<Sheets>();
  const skills = useSkills();
  const progress = useSkillProgress();
  const topicsQuery = useTopics(id);
  const skill = skills.data?.find((s) => s.id === id);
  const topics = topicsQuery.data;
  const shownTopics = useMemo(() => shownTopicsOf(topics), [topics]);
  const entries = useMemo(() => entriesOf(progress.data, id), [progress.data, id]);

  const createLog = useOfflineMutation(progressMutations.create);
  const updateLog = useOfflineMutation(progressMutations.update);
  const clearLog = useOfflineMutation(progressMutations.clear);
  const addTopic = useOfflineMutation(createTopic);
  const changeTopic = useOfflineMutation(updateTopic);
  const dropTopic = useOfflineMutation(removeTopic);
  const rename = useOfflineMutation(renameSkill);
  const remove = useOfflineMutation(removeSkill);
  const readd = useOfflineMutation(createSkill);
  const archive = useOfflineMutation(archiveSkill);
  const unarchive = useOfflineMutation(unarchiveSkill);
  const shelveTopic = useOfflineMutation(archiveTopic);
  const unshelveTopic = useOfflineMutation(unarchiveTopic);

  const [draftState, setDraft] = useState<ProgressDraft>(() => ({ id: null, prevDate: null, level: 'l0', topicId: null, topicName: null, date: today(), notes: '' }));
  // An entry made offline, or a topic just added, holds its local id until it syncs
  const resolve = useServerIds();
  const draft = useMemo(
    () => ({ ...draftState, id: resolveId(resolve, draftState.id), topicId: resolveId(resolve, draftState.topicId) }),
    [draftState, resolve]
  );
  const [topic, setTopic] = useState<SkillTopic | null>(null);

  const loads = [skills, progress];
  const { pending, error: loadError } = sectionLoad(loads);
  const showSkeleton = useDelayed(pending);
  const back = () => goBackOr(GROWTH_SKILLS);

  function openNew() {
    const latest = entries[0];
    setDraft({ id: null, prevDate: null, level: latest ? levelOf(latest.progress).value : 'l0', topicId: null, topicName: null, date: today(), notes: '' });
    flow.show('log');
  }

  function varsOf(d: ProgressDraft): ProgressVars {
    return {
      skillId: id,
      skillName: skill?.name ?? '',
      skillTopicId: d.topicId,
      skillTopicName: d.topicName,
      progress: levelByValue(d.level).progress,
      date: d.date,
      notes: d.notes.trim() || null,
    };
  }

  function saveLog() {
    flow.close();
    const vars = varsOf(draft);
    if (draft.id) {
      const before = entries.find((l) => l.id === draft.id);
      const logId = draft.id;
      update(vars, logId, before);
      return;
    }
    const { clientId } = createLog.mutate(vars, {
      // "Arabic language logged", as every other log confirms (GR-Study-logged, HL-Logged)
      toast: { message: `${vars.skillName} logged`, action: 'Undo', onAction: () => clearLog.mutate({ id: clientId, date: vars.date }, { toast: null }) },
    });
  }

  function update(vars: ProgressVars, logId: string, before: SkillProgressLog | undefined) {
    updateLog.mutate(
      { ...vars, id: logId, prevDate: draft.prevDate ?? vars.date },
      before
        ? {
            toast: {
              message: 'Changes saved',
              keepUndo: true, // an edit keeps its Undo offline (PROPOSED)
              action: 'Undo',
              onAction: () => updateLog.mutate({ ...varsOf(draftOf(before, topics)), id: logId, prevDate: vars.date }, { toast: null }),
            },
          }
        : { toast: null }
    );
  }

  function clearEntry() {
    const before = entries.find((l) => l.id === draft.id);
    flow.close();
    if (!before) return;
    clearLog.mutate(
      { id: before.id, date: dayOf(before.date) },
      { toast: { message: 'Entry cleared', action: 'Undo', onAction: () => createLog.mutate(varsOf(draftOf(before, topics)), { toast: null }) } }
    );
  }

  /**
   * Brings a removed topic back (Undo). The API creates every topic as To
   * learn (its POST takes only the name), so a Covered one gets a PATCH
   * queued straight behind the create, under the create's local id.
   */
  function restoreTopic(skillId: string, t: { name: string; isPending: boolean }) {
    const { clientId } = addTopic.mutate({ skillId, name: t.name, isPending: t.isPending }, { toast: null });
    if (!t.isPending) changeTopic.mutate({ skillId, id: clientId, isPending: false }, { toast: null });
  }

  /** A press on a topic's circle: covered, or back to learn. */
  function markTopic(t: SkillTopic) {
    const isPending = !t.isPending;
    changeTopic.mutate(
      { skillId: id, id: t.id, isPending },
      { toast: { message: isPending ? `${t.name} is back to learn` : `${t.name} covered`, action: 'Undo', onAction: () => changeTopic.mutate({ skillId: id, id: t.id, isPending: t.isPending }, { toast: null }) } }
    );
  }

  function removeThisSkill() {
    if (!skill) return;
    flow.close();
    const name = skill.name;
    const kept = shownTopics.map((t) => ({ name: t.name, isPending: t.isPending }));
    remove.mutate(
      { id },
      {
        toast: {
          message: `${name} removed`,
          action: 'Undo',
          onAction: () => {
            const { clientId } = readd.mutate({ name }, { toast: null });
            for (const t of kept) restoreTopic(clientId, t);
          },
        },
      }
    );
    back();
  }

  /** A skill with entries leaves Skills; its entries keep it (PLAN: archive, not delete). */
  function archiveThisSkill() {
    if (!skill) return;
    flow.close();
    const name = skill.name;
    archive.mutate(
      { id, at: new Date().toISOString() },
      { toast: { message: `${name} archived`, keepUndo: true, action: 'Undo', onAction: () => unarchive.mutate({ id }, { toast: null }) } }
    );
    back();
  }

  const sheets = (
    <>
      <SkillLogSheet
        visible={flow.is('log')}
        skillName={skill?.name ?? ''}
        draft={draft}
        onDraft={setDraft}
        onChooseTopic={() => flow.swap('topicPick')}
        onChooseDay={() => flow.swap('day')}
        onSave={saveLog}
        onClear={clearEntry}
        onClose={flow.close}
        onClosed={flow.onClosed}
      />
      <DayPickerSheet
        visible={flow.is('day')}
        value={draft.date}
        onChoose={(date) => {
          setDraft((d) => ({ ...d, date }));
          flow.swap('log');
        }}
        onClose={() => flow.swap('log')}
        onClosed={flow.onClosed}
      />
      <ChoiceSheet
        visible={flow.is('topicPick')}
        title="Topic, if it’s about one"
        options={[
          { value: '', label: NO_TOPIC },
          ...shownTopics.map((t) => ({ value: t.id, label: t.name })),
          // A topic archived since keeps its place on the entry being edited
          ...(draft.topicId && !shownTopics.some((t) => t.id === draft.topicId) ? [{ value: draft.topicId, label: draft.topicName ?? '' }] : []),
        ]}
        value={draft.topicId ?? ''}
        onChoose={(v) => {
          const name = v ? (shownTopics.find((t) => t.id === v)?.name ?? draft.topicName) : null;
          setDraft((d) => ({ ...d, topicId: v || null, topicName: name ?? null }));
          flow.swap('log');
        }}
        onClose={() => flow.swap('log')}
        onClosed={flow.onClosed}
      />
      <TopicSheet
        visible={flow.is('topic')}
        topic={topic}
        topics={topics ?? []}
        onSave={(change) => {
          flow.close();
          if (!topic) return;
          const before = { name: topic.name, isPending: topic.isPending };
          if (change.name === before.name && change.isPending === before.isPending) return;
          changeTopic.mutate(
            { skillId: id, id: topic.id, ...change },
            { toast: { message: 'Topic saved', keepUndo: true, action: 'Undo', onAction: () => changeTopic.mutate({ skillId: id, id: topic.id, ...before }, { toast: null }) } }
          );
        }}
        onRemove={() => {
          flow.close();
          if (!topic) return;
          const t = topic;
          dropTopic.mutate(
            { skillId: id, id: t.id },
            { toast: { message: `${t.name} removed`, action: 'Undo', onAction: () => restoreTopic(id, t) } }
          );
        }}
        onArchive={() => {
          flow.close();
          if (!topic) return;
          const t = topic;
          shelveTopic.mutate(
            { skillId: id, id: t.id, at: new Date().toISOString() },
            { toast: { message: `${t.name} archived`, keepUndo: true, action: 'Undo', onAction: () => unshelveTopic.mutate({ skillId: id, id: t.id }, { toast: null }) } }
          );
        }}
        onClose={flow.close}
      />
      <AddTopicSheet
        visible={flow.is('addTopic')}
        topics={topics ?? []}
        onAdd={(name) => {
          flow.close();
          addTopic.mutate({ skillId: id, name, isPending: true }, { toast: { message: `${name} added` } });
        }}
        onClose={flow.close}
      />
      <RenameSkillSheet
        visible={flow.is('rename')}
        name={skill?.name ?? ''}
        entries={Math.max(entries.length, skill?.usageCount ?? 0)}
        otherNames={(skills.data ?? []).filter((s) => s.id !== id).map((s) => s.name)}
        onSave={(name) => {
          flow.close();
          if (!skill || name === skill.name) return;
          const before = skill.name;
          rename.mutate({ id, name }, { toast: { message: 'Name saved', keepUndo: true, action: 'Undo', onAction: () => rename.mutate({ id, name: before }, { toast: null }) } });
        }}
        onRemove={removeThisSkill}
        onArchive={archiveThisSkill}
        onShowEntries={flow.close}
        onClose={flow.close}
      />
    </>
  );

  if (loadError) {
    return (
      <SettingsScreen backLabel="Skills" onBack={back}>
        <LoadError what="this skill" error={loadError} onRetry={() => retryLoad(loads)} />
      </SettingsScreen>
    );
  }
  if (pending) {
    return (
      <SettingsScreen backLabel="Skills" onBack={back}>
        {showSkeleton ? <SectionSkeleton rows={4} /> : null}
      </SettingsScreen>
    );
  }
  if (!skill || skill.archivedAt) {
    // PROPOSED: removed (here or on another device) or never synced
    return (
      <SettingsScreen backLabel="Skills" onBack={back}>
        <EmptyState icon="learn" title="This skill isn’t here any more">
          It may have been removed on another device.
        </EmptyState>
      </SettingsScreen>
    );
  }

  const latest = entries[0];
  const topicsLoading = topics === undefined && topicsQuery.fetchStatus === 'fetching';
  const topicsMissing = topics === undefined && !topicsLoading && !id.startsWith('local-');
  return (
    <SettingsScreen backLabel="Skills" onBack={back} title={skill.name} body={latest ? saidLine(latest.progress, dayOf(latest.date)) : undefined}>
      <Button variant="primary" size="lg" block onPress={openNew}>
        Say how it’s going
      </Button>
      {topicsLoading ? null : (
        <ListGroup title="Topics" footer={topicsMissing ? 'Your topics couldn’t be loaded just now. They’re safe, and show here once they are.' : undefined}>
          {shownTopics.map((t) => (
            <CheckRow
              key={t.id}
              state={t.isPending ? 'open' : 'done'}
              markLabel={`${t.name}: ${t.isPending ? 'To learn' : 'Covered'}`}
              markHint={t.isPending ? 'Marks it covered' : 'Puts it back to learn'}
              onMark={() => markTopic(t)}
              pressLabel={`${t.name}, ${t.isPending ? 'To learn' : 'Covered'}`}
              onPress={() => {
                setTopic(t);
                flow.show('topic');
              }}
            >
              <Text color={t.isPending ? 'ink' : 'inkMuted'} style={styles.words}>
                {t.name}
              </Text>
            </CheckRow>
          ))}
          <ListRow icon="plus" title="Add a topic" tone="action" onPress={() => flow.show('addTopic')} />
        </ListGroup>
      )}
      <DiaryList
        groups={groupByDay(entries, (l) => dayOf(l.date))}
        row={(l) => ({
          key: l.id,
          title: levelOf(l.progress).label,
          subtitle: entrySubtitle(l, topics),
          onPress: () => {
            setDraft(draftOf(l, topics));
            flow.show('log');
          },
        })}
      />
      <View style={styles.center}>
        <Button variant="quiet" size="md" icon="edit" onPress={() => flow.show('rename')}>
          Rename or remove
        </Button>
      </View>
      {sheets}
    </SettingsScreen>
  );
}

const useStyles = makeStyles(() => ({
  words: { flex: 1 },
  center: { alignItems: 'center' },
}));
