import { View } from 'react-native';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Text } from '@/components/ui/Text';
import { makeStyles } from '@/theme';
import { atLevel, levelOf } from '../levels';
import type { ReminderSettings } from '../settings';
import { LEVEL_OPTIONS } from './options';

/** How many come, from the fewest to the most. Takes effect at once. */
export function LevelPicker({ settings, change }: { settings: ReminderSettings; change: (next: Partial<ReminderSettings>) => void }) {
  const styles = useStyles();
  const level = levelOf(settings);
  return (
    <View style={styles.section}>
      <SectionTitle>How many</SectionTitle>
      <RadioGroup label="How many" value={level} onChange={(next) => change(atLevel(next, settings))} options={LEVEL_OPTIONS} />
      <Text variant="caption" color="inkMuted" style={styles.words}>
        {level ? 'Whatever you log is asked about no more, so a day you answer is quieter.' : 'You have your own mix. Choosing one of these replaces it.'}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[3] },
  words: { paddingHorizontal: t.space[1] },
}));
