import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Chip } from '@/components/ui/Chip';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { makeStyles } from '@/theme';

/** An overline heading over a wrap of chips: "Which prayer", "What you did". */
export function ChipGroup({ heading, hideHeading, children }: { heading: string; hideHeading?: boolean; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.group} accessibilityRole="radiogroup" accessibilityLabel={heading}>
      {hideHeading ? null : (
        <Text variant="overline" color="inkMuted" accessibilityRole="header">
          {heading}
        </Text>
      )}
      <View style={styles.chips}>{children}</View>
    </View>
  );
}

export interface TypeChipsProps<T extends { id: string; name: string }> {
  heading: string;
  /** No visible heading (DK-Counter's chips); the screen reader still hears it. */
  hideHeading?: boolean;
  types: T[];
  value: string | null;
  onChange: (type: T) => void;
  /** The last chip: "Add a type" (OP-Log) or "Add" (DK, FC). */
  addLabel: string;
  onAdd: () => void;
}

/** One chip per type, single choice, then the add chip. */
export function TypeChips<T extends { id: string; name: string }>({ heading, hideHeading, types, value, onChange, addLabel, onAdd }: TypeChipsProps<T>) {
  return (
    <ChipGroup heading={heading} hideHeading={hideHeading}>
      {types.map((t) => (
        <Chip key={t.id} selected={t.id === value} onChange={() => onChange(t)}>
          {t.name}
        </Chip>
      ))}
      <Chip icon="plus" selected={false} onChange={onAdd}>
        {addLabel}
      </Chip>
    </ChipGroup>
  );
}

/** A count on the surface: label (and a caption) at the start, the control at the end (OP-Log, QR-Log). */
export function CountRow({ label, caption, captionTone = 'muted', children }: { label: string; caption?: string; captionTone?: 'muted' | 'danger'; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.countRow}>
      <View style={styles.countText}>
        <Text variant="label">{label}</Text>
        {caption ? (
          <Text variant="caption" color={captionTone === 'danger' ? 'danger' : 'inkMuted'} accessibilityRole={captionTone === 'danger' ? 'alert' : undefined}>
            {caption}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/** "Only you can see this." with the lock, under a note or a log (2-patterns.md, Privacy surfaces). */
export function PrivateLine({ children = 'Only you can see this.', align = 'center' }: { children?: string; align?: 'center' | 'top' }) {
  const styles = useStyles();
  return (
    <View style={[styles.private, align === 'top' && styles.privateTop]}>
      <Icon name="lock" size={16} color="inkMuted" />
      <Text variant="caption" color="inkMuted" style={styles.privateText}>
        {children}
      </Text>
    </View>
  );
}

/** A note field with the privacy line under it. */
export function NoteField({ value, onChangeText, placeholder }: { value: string; onChangeText: (t: string) => void; placeholder: string }) {
  const styles = useStyles();
  return (
    <View style={styles.note}>
      <TextField label="Note" placeholder={placeholder} multiline value={value} onChangeText={onChangeText} maxLength={500} />
      <PrivateLine />
    </View>
  );
}

/** A caption right under the sheet title ("Saturday 12 December"). */
/**
 * PROPOSED copy (no design): under "Clear this log" for a log older than the
 * API lets anyone log (a year back). Clearing it is for good: logging it again,
 * which Undo does, would be refused (review-m3b note 2).
 */
export const OLD_LOG_CLEAR_NOTE = 'This log is more than a year old. Once cleared, it can’t be added back.';

/** The note under "Clear this log" when that clear can't be undone. */
export function OldLogClearNote() {
  return (
    <Text variant="caption" color="inkMuted" align="center">
      {OLD_LOG_CLEAR_NOTE}
    </Text>
  );
}

export function SheetCaption({ children }: { children: string }) {
  const styles = useStyles();
  return (
    <Text variant="caption" color="inkMuted" style={styles.sheetCaption}>
      {children}
    </Text>
  );
}

/** A line of body text under the sheet title (Add a type). */
export function SheetLead({ children }: { children: string }) {
  const styles = useStyles();
  return (
    <Text color="inkMuted" style={styles.sheetLead}>
      {children}
    </Text>
  );
}

const useStyles = makeStyles((t) => ({
  group: { gap: t.space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  countRow: {
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.md,
    paddingHorizontal: t.space[4],
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: t.space[3],
  },
  countText: { flex: 1 },
  private: { flexDirection: 'row', alignItems: 'center', gap: t.space[1] },
  privateTop: { alignItems: 'flex-start', gap: t.space[2] },
  privateText: { flexShrink: 1 },
  // The caption tucks up under the field (margin -space-2 in the recipes)
  note: { gap: t.space[2] },
  // Tucked up under the sheet title (margin -space-3 in the recipes)
  sheetCaption: { marginTop: -t.space[3] },
  sheetLead: { marginTop: -t.space[2] },
}));
