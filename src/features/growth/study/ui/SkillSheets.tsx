import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { SelectField } from '@/components/ui/SelectField';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import type { SkillTopic } from '@/api/growth';
import { makeStyles } from '@/theme';
import { NAME_HELPER } from '../../shared/AddItemSheet';
import { dayHeading, dayWithToday, type Day } from '../../shared/dates';
import { NoteField, noteError } from '../../shared/FormParts';
import { cleanName, sameName } from '../../shared/mutations';
import { entriesCount, LEVELS, type LevelValue } from '../skills';

// ── Say how it's going ─────────────────────────────────────────────────────────

export interface ProgressDraft {
  id: string | null;
  prevDate: Day | null;
  level: LevelValue;
  topicId: string | null;
  topicName: string | null;
  date: Day;
  notes: string;
}

export interface SkillLogSheetProps {
  visible: boolean;
  skillName: string;
  draft: ProgressDraft;
  onDraft: (d: ProgressDraft) => void;
  onChooseTopic: () => void;
  onChooseDay: () => void;
  onSave: () => void;
  onClear: () => void;
  onClose: () => void;
  onClosed?: () => void;
}

/** GR-Skill-log ("How’s Arabic going?") and GR-Skill-log-edit (titled with its day). */
export function SkillLogSheet({ visible, skillName, draft, onDraft, onChooseTopic, onChooseDay, onSave, onClear, onClose, onClosed }: SkillLogSheetProps) {
  const editing = !!draft.id;
  return (
    <Sheet
      visible={visible}
      title={editing ? dayHeading(draft.prevDate ?? draft.date) : `How’s ${skillName} going?`}
      onClose={onClose}
      onClosed={onClosed}
      size="large"
      actions={
        <>
          <Button variant="primary" size="lg" block disabled={!!noteError(draft.notes)} onPress={onSave}>
            {editing ? 'Save changes' : 'Save'}
          </Button>
          {editing ? (
            <Button variant="quiet" size="lg" block onPress={onClear}>
              Clear this entry
            </Button>
          ) : null}
        </>
      }
    >
      <RadioGroup
        label="How it’s going"
        options={LEVELS.map(({ value, label, description }) => ({ value, label, description }))}
        value={draft.level}
        onChange={(level) => onDraft({ ...draft, level })}
      />
      <SelectField label="Topic, if it’s about one" value={draft.topicName ?? undefined} placeholder={NO_TOPIC} onPress={onChooseTopic} />
      <SelectField label="Day" icon="today" value={dayWithToday(draft.date)} onPress={onChooseDay} />
      <NoteField value={draft.notes} onChangeText={(notes) => onDraft({ ...draft, notes })} placeholder="Anything you want to remember" />
    </Sheet>
  );
}

/** PROPOSED: the topic field's empty value, and the first choice in its sheet. */
export const NO_TOPIC = 'Not about one topic';

// ── A topic ────────────────────────────────────────────────────────────────────

type Stands = 'pending' | 'covered';

export interface TopicSheetProps {
  visible: boolean;
  topic: SkillTopic | null;
  /** The skill's other topics, to catch a name already used. */
  topics: SkillTopic[];
  onSave: (change: { name: string; isPending: boolean }) => void;
  onRemove: () => void;
  /** A topic in entries is archived instead of removed (PLAN: archive, not delete). */
  onArchive: () => void;
  onClose: () => void;
}

/** PROPOSED: GR-Topic for a topic in entries, which now offers Archive (the design shows only the caption). */
export const topicInUseCaption = (used: number) => `In ${entriesCount(used)}, so it stays as a record. You can rename it, or archive it to take it off this skill.`;

export const TOPIC_NAME_TAKEN = 'This skill already has a topic with this name';

/** GR-Topic: where it stands, its name, and Remove while no entry uses it (Archive once one does, PROPOSED). */
export function TopicSheet({ visible, topic, topics, onSave, onRemove, onArchive, onClose }: TopicSheetProps) {
  const styles = useStyles();
  const [name, setName] = useState('');
  const [stands, setStands] = useState<Stands>('pending');
  const [error, setError] = useState<string | undefined>();
  useEffect(() => {
    if (visible && topic) {
      setName(topic.name);
      setStands(topic.isPending ? 'pending' : 'covered');
      setError(undefined);
    }
  }, [visible, topic]);
  const used = topic?.usageCount ?? 0;

  function save() {
    const clean = cleanName(name);
    if (clean.length < 2 || clean.length > 100) return setError(NAME_HELPER);
    if (topics.some((t) => t.id !== topic?.id && sameName(t.name, clean))) return setError(TOPIC_NAME_TAKEN);
    onSave({ name: clean, isPending: stands === 'pending' });
  }

  return (
    <Sheet
      visible={visible}
      title={topic?.name ?? ''}
      onClose={onClose}
      actions={
        <>
          <Button variant="primary" size="lg" block onPress={save}>
            Save
          </Button>
          {used === 0 ? (
            // danger-quiet in the design; the Button has no such variant yet
            <Button variant="quiet" size="lg" block onPress={onRemove}>
              Remove topic
            </Button>
          ) : (
            // PROPOSED
            <Button variant="quiet" size="lg" block onPress={onArchive}>
              Archive topic
            </Button>
          )}
        </>
      }
    >
      <View style={styles.field}>
        <Text variant="label">Where it stands</Text>
        <SegmentedControl<Stands>
          block
          label="Where it stands"
          options={[
            { value: 'pending', label: 'To learn' },
            { value: 'covered', label: 'Covered' },
          ]}
          value={stands}
          onChange={setStands}
        />
      </View>
      <TextField
        label="Topic"
        value={name}
        onChangeText={(t) => {
          setName(t);
          if (error) setError(undefined);
        }}
        helper={error ? undefined : NAME_HELPER}
        error={error}
        maxLength={100}
      />
      <Text variant="caption" color="inkMuted">
        {used === 0 ? 'Not in any entry yet, so it can be removed.' : topicInUseCaption(used)}
      </Text>
    </Sheet>
  );
}

// ── Add a topic ────────────────────────────────────────────────────────────────

export interface AddTopicSheetProps {
  visible: boolean;
  topics: SkillTopic[];
  /** A name of an archived topic is allowed: the create brings that one back (409 handler). */
  onAdd: (name: string) => void;
  onClose: () => void;
}

/** PROPOSED: GR-Skill-detail's "Add a topic" opens this short form (the Topic field of GR-Skill-add). */
export function AddTopicSheet({ visible, topics, onAdd, onClose }: AddTopicSheetProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | undefined>();
  useEffect(() => {
    if (visible) {
      setName('');
      setError(undefined);
    }
  }, [visible]);

  function submit() {
    const clean = cleanName(name);
    if (clean.length < 2 || clean.length > 100) return setError(NAME_HELPER);
    const same = topics.find((t) => sameName(t.name, clean));
    if (same && !same.archivedAt) return setError(TOPIC_NAME_TAKEN);
    onAdd(clean);
  }

  return (
    <Sheet
      visible={visible}
      title="Add a topic"
      onClose={onClose}
      actions={
        <Button variant="primary" size="lg" block onPress={submit}>
          Add topic
        </Button>
      }
    >
      <TextField
        label="Topic"
        value={name}
        onChangeText={(t) => {
          setName(t);
          if (error) setError(undefined);
        }}
        helper={error ? undefined : NAME_HELPER}
        error={error}
        maxLength={100}
        autoCapitalize="sentences"
        returnKeyType="done"
        onSubmitEditing={submit}
      />
    </Sheet>
  );
}

// ── Rename or remove ───────────────────────────────────────────────────────────

export interface RenameSkillSheetProps {
  visible: boolean;
  name: string;
  /** Entries in How it's gone: a skill with any can't be removed (409). */
  entries: number;
  /** Their other skills, archived ones included, to catch a name already used. */
  otherNames: string[];
  onSave: (name: string) => void;
  onRemove: () => void;
  /** A skill with entries is archived instead of removed (PLAN: archive, not delete). */
  onArchive: () => void;
  onShowEntries: () => void;
  onClose: () => void;
}

/** PROPOSED: GR-Skill-cant-remove's words, now that a skill with entries can be archived. */
export const skillInUseBody = (entries: number) =>
  `It has ${entriesCount(entries)} in How it’s gone. Archive it to take it off your skills and keep those entries, or keep it here as a record.`;

export const SKILL_NAME_TAKEN = 'You already have a skill with this name';

/** GR-Skill-cant-remove (with Archive, PROPOSED), and the same sheet with Remove while it has no entries. */
export function RenameSkillSheet({ visible, name: current, entries, otherNames, onSave, onRemove, onArchive, onShowEntries, onClose }: RenameSkillSheetProps) {
  const [name, setName] = useState(current);
  const [error, setError] = useState<string | undefined>();
  useEffect(() => {
    if (visible) {
      setName(current);
      setError(undefined);
    }
  }, [visible, current]);

  function save() {
    const clean = cleanName(name);
    if (clean.length < 2 || clean.length > 100) return setError(NAME_HELPER);
    if (otherNames.some((n) => sameName(n, clean))) return setError(SKILL_NAME_TAKEN);
    onSave(clean);
  }

  return (
    <Sheet
      visible={visible}
      title="Rename or remove"
      onClose={onClose}
      actions={
        <>
          <Button variant="primary" size="lg" block onPress={save}>
            Save name
          </Button>
          {entries === 0 ? (
            // danger-quiet in the design; the Button has no such variant yet
            <Button variant="quiet" size="lg" block onPress={onRemove}>
              Remove skill
            </Button>
          ) : (
            // PROPOSED
            <Button variant="quiet" size="lg" block onPress={onArchive}>
              Archive skill
            </Button>
          )}
        </>
      }
    >
      <TextField
        label="Name"
        value={name}
        onChangeText={(t) => {
          setName(t);
          if (error) setError(undefined);
        }}
        helper={error ? undefined : NAME_HELPER}
        error={error}
        maxLength={100}
      />
      {entries > 0 ? (
        <Notice title={`${current} can’t be removed yet`} actionLabel="Show its entries" onAction={onShowEntries}>
          {skillInUseBody(entries)}
        </Notice>
      ) : (
        <Text variant="caption" color="inkMuted">
          Not in any entry yet, so it can be removed.
        </Text>
      )}
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  field: { gap: t.space[2] },
}));
