import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { RadioGroup, type RadioOption } from '@/components/ui/RadioGroup';
import { Sheet } from '@/components/ui/Sheet';

export interface ChoiceSheetProps<T extends string> {
  visible: boolean;
  /** The SelectField's label, as the sheet title ("Counted in", "Topic, if it’s about one"). */
  title: string;
  options: RadioOption<T>[];
  value: T;
  onChoose: (value: T) => void;
  onClose: () => void;
  onClosed?: () => void;
}

/**
 * What a SelectField on a log sheet opens: its choices as a RadioGroup, then
 * Choose. PROPOSED: pages 09 and 10 draw the fields, not what they open; this
 * follows the Day picker (one sheet, a primary Choose at the bottom).
 */
export function ChoiceSheet<T extends string>({ visible, title, options, value, onChoose, onClose, onClosed }: ChoiceSheetProps<T>) {
  const [choice, setChoice] = useState<T>(value);
  useEffect(() => {
    if (visible) setChoice(value);
  }, [visible, value]);
  return (
    <Sheet
      visible={visible}
      title={title}
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <Button variant="primary" size="lg" block onPress={() => onChoose(choice)}>
          Choose
        </Button>
      }
    >
      <RadioGroup label={title} options={options} value={choice} onChange={setChoice} />
    </Sheet>
  );
}
