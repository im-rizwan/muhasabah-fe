import type { Sex } from '@/api/schemas';
import { Chip } from '@/components/ui/Chip';
import { Text } from '@/components/ui/Text';
import { ChipGroup } from '@/features/shared/FormParts';

const OPTIONS: { value: Sex; label: string }[] = [
  { value: 'MALE', label: 'Male' },
  { value: 'FEMALE', label: 'Female' },
];

/** Male or female, or neither: a press on the chosen one takes it back. It changes what is offered, and closes nothing. */
export function SexChoice({ value, onChange }: { value: Sex | null; onChange: (sex: Sex | null) => void }) {
  return (
    <>
      <ChipGroup heading="Male or female (optional)">
        {OPTIONS.map((o) => (
          <Chip key={o.value} selected={value === o.value} onChange={(on) => onChange(on ? o.value : null)}>
            {o.label}
          </Chip>
        ))}
      </ChipGroup>
      <Text variant="caption" color="inkMuted">
        So we can offer what fits you, such as excused days and Friday prayer.
      </Text>
    </>
  );
}
