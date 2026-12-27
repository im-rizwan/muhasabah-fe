import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Sheet } from '@/components/ui/Sheet';
import { TextField } from '@/components/ui/TextField';
import { makeStyles } from '@/theme';
import { SheetLead } from '@/features/shared/FormParts';
import { countError, countText, GOALS, parseCount } from '../dhikr';

export interface DhikrGoalChipsProps {
  goal: number;
  onGoal: (n: number) => void;
  /** Opens the sheet for any other number. */
  onOther: () => void;
}

/** Under the circle: the number it counts to. The last chip holds a number of the person's own, and opens it to change. */
export function DhikrGoalChips({ goal, onGoal, onOther }: DhikrGoalChipsProps) {
  const styles = useStyles();
  const own = !(GOALS as readonly number[]).includes(goal);
  return (
    <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Count to">
      {GOALS.map((n) => (
        <Chip key={n} selected={goal === n} onChange={() => onGoal(n)} accessibilityLabel={`Count to ${countText(n)}`}>
          {countText(n)}
        </Chip>
      ))}
      <Chip selected={own} onChange={onOther} accessibilityLabel={own ? `Count to ${countText(goal)}. Opens to change it` : 'Count to another number'}>
        {own ? countText(goal) : 'Other'}
      </Chip>
    </View>
  );
}

export interface DhikrGoalSheetProps {
  visible: boolean;
  goal: number;
  onGoal: (n: number) => void;
  onClose: () => void;
  onClosed?: () => void;
}

/** Any number to count to. */
export function DhikrGoalSheet({ visible, goal, onGoal, onClose, onClosed }: DhikrGoalSheetProps) {
  const [text, setText] = useState('');
  useEffect(() => {
    if (visible) setText((GOALS as readonly number[]).includes(goal) ? '' : String(goal));
    // The number as it is when the sheet opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  const n = parseCount(text);
  const error = text.trim() ? countError(n) : undefined;
  const ok = n !== null && !countError(n);
  const save = () => {
    if (ok) onGoal(n);
  };
  return (
    <Sheet
      visible={visible}
      title="Count to"
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <Button variant="primary" size="lg" block disabled={!ok} onPress={save}>
          {ok ? `Count to ${countText(n)}` : 'Count'}
        </Button>
      }
    >
      <SheetLead>The circle takes as many points as the number you choose. Past a hundred it goes round in hundreds.</SheetLead>
      <TextField
        label="Your number"
        value={text}
        onChangeText={setText}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={7}
        error={error}
        returnKeyType="done"
        onSubmitEditing={save}
      />
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2], justifyContent: 'center' },
}));
