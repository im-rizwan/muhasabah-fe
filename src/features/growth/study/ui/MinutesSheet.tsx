import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { TextField } from '@/components/ui/TextField';
import { parseMinutes, STUDY_MAX_MINS } from '../logic';

export interface MinutesSheetProps {
  visible: boolean;
  value: number;
  onChoose: (mins: number) => void;
  onClose: () => void;
  onClosed?: () => void;
}

/**
 * "Tap the time to type it" (GR-Log-study): any amount, in minutes. PROPOSED:
 * the Stepper has no typing of its own, so the time opens this short sheet.
 */
export function MinutesSheet({ visible, value, onChoose, onClose, onClosed }: MinutesSheetProps) {
  const [text, setText] = useState(String(value));
  const [error, setError] = useState<string | undefined>();
  useEffect(() => {
    if (visible) {
      setText(String(value));
      setError(undefined);
    }
  }, [visible, value]);

  function done() {
    const mins = parseMinutes(text);
    if (mins === null || mins < 1 || mins > STUDY_MAX_MINS) {
      setError(`A whole number of minutes, 1 to ${STUDY_MAX_MINS}`);
      return;
    }
    onChoose(mins);
  }

  return (
    <Sheet
      visible={visible}
      title="How long"
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <Button variant="primary" size="lg" block onPress={done}>
          Done
        </Button>
      }
    >
      <TextField
        label="Minutes"
        value={text}
        onChangeText={(t) => {
          setText(t);
          if (error) setError(undefined);
        }}
        error={error}
        inputMode="numeric"
        keyboardType="number-pad"
        maxLength={4}
        returnKeyType="done"
        onSubmitEditing={done}
        autoFocus
      />
    </Sheet>
  );
}
