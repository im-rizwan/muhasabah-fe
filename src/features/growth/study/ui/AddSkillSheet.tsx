import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import type { Skill } from '@/api/growth';
import { makeStyles } from '@/theme';
import { NAME_HELPER } from '../../shared/AddItemSheet';
import { cleanName, sameName } from '../../shared/mutations';
import { LEVELS, type LevelValue } from '../skills';

/** What Add skill hands back: a clean name, its topics (cleaned, no repeats) and where they are now. */
export interface NewSkill {
  name: string;
  /** Set when the name is one of theirs they archived: it comes back instead of a new one. */
  archivedId: string | null;
  topics: string[];
  level: LevelValue;
}

export const NAME_TAKEN = 'You already have a skill with this name';

const validName = (n: string) => n.length >= 2 && n.length <= 100;

/**
 * Checks the Add a skill form. A name already on their list is refused
 * (GR-Skill-name-error); an archived one of theirs comes back. Empty topic
 * fields are skipped and repeats kept once.
 */
export function checkNewSkill(
  name: string,
  topics: string[],
  skills: Skill[] | undefined
): { ok: true; skill: Omit<NewSkill, 'level'> } | { ok: false; nameError?: string; topicErrors: (string | undefined)[] } {
  const clean = cleanName(name);
  const taken = (skills ?? []).find((s) => sameName(s.name, clean));
  const nameError = !validName(clean) ? NAME_HELPER : taken && !taken.archivedAt ? NAME_TAKEN : undefined;
  const cleaned = topics.map(cleanName);
  const topicErrors = cleaned.map((t) => (t && !validName(t) ? NAME_HELPER : undefined));
  if (nameError || topicErrors.some(Boolean)) return { ok: false, nameError, topicErrors };
  const unique: string[] = [];
  for (const t of cleaned) if (t && !unique.some((u) => sameName(u, t))) unique.push(t);
  return { ok: true, skill: { name: clean, archivedId: taken?.archivedAt ? taken.id : null, topics: unique } };
}

export interface AddSkillSheetProps {
  visible: boolean;
  /** Their skills, archived ones included. */
  skills: Skill[] | undefined;
  onAdd: (skill: NewSkill) => void;
  onClose: () => void;
}

/** GR-Skill-add, GR-Skill-name-error. */
export function AddSkillSheet({ visible, skills, onAdd, onClose }: AddSkillSheetProps) {
  const styles = useStyles();
  const [name, setName] = useState('');
  const [topics, setTopics] = useState<string[]>(['']);
  const [level, setLevel] = useState<LevelValue>('l0');
  const [nameError, setNameError] = useState<string | undefined>();
  const [topicErrors, setTopicErrors] = useState<(string | undefined)[]>([]);

  useEffect(() => {
    if (visible) {
      setName('');
      setTopics(['']);
      setLevel('l0');
      setNameError(undefined);
      setTopicErrors([]);
    }
  }, [visible]);

  function submit() {
    const res = checkNewSkill(name, topics, skills);
    if (!res.ok) {
      setNameError(res.nameError);
      setTopicErrors(res.topicErrors);
      return;
    }
    onAdd({ ...res.skill, level });
  }

  return (
    <Sheet
      visible={visible}
      title="Add a skill"
      onClose={onClose}
      size="large"
      actions={
        <Button variant="primary" size="lg" block onPress={submit}>
          Add skill
        </Button>
      }
    >
      <TextField
        label="Skill"
        value={name}
        onChangeText={(t) => {
          setName(t);
          if (nameError) setNameError(undefined);
        }}
        helper={nameError ? undefined : NAME_HELPER}
        error={nameError}
        maxLength={100}
        autoCapitalize="sentences"
      />
      <View style={styles.group}>
        <Text variant="overline" color="inkMuted" accessibilityRole="header">
          Topics, if you want to break it down
        </Text>
        <View style={styles.group}>
          {topics.map((t, i) => (
            <TextField
              key={i}
              label="Topic"
              value={t}
              onChangeText={(v) => {
                setTopics((list) => list.map((x, j) => (j === i ? v : x)));
                if (topicErrors[i]) setTopicErrors((list) => list.map((x, j) => (j === i ? undefined : x)));
              }}
              error={topicErrors[i]}
              maxLength={100}
              autoCapitalize="sentences"
            />
          ))}
          <View style={styles.start}>
            <Button variant="quiet" icon="plus" size="sm" onPress={() => setTopics((list) => [...list, ''])}>
              Add another topic
            </Button>
          </View>
        </View>
      </View>
      <RadioGroup
        label="Where you are now"
        options={LEVELS.map(({ value, label, description }) => ({ value, label, description }))}
        value={level}
        onChange={setLevel}
      />
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  group: { gap: t.space[2] },
  start: { alignItems: 'flex-start' },
}));
