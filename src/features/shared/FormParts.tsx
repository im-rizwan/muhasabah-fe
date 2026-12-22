import { forwardRef, useCallback, useRef, type ReactNode, type RefObject } from 'react';
import { AccessibilityInfo, Pressable, View, type StyleProp, type TextInput, type ViewStyle } from 'react-native';
import { Chip } from '@/components/ui/Chip';
import { Icon } from '@/components/ui/Icon';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { makeStyles } from '@/theme';

/** An overline heading over a wrap of chips: "Which prayer", "What you did". */
export function ChipGroup({ heading, hideHeading, children }: { heading: string; hideHeading?: boolean; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.group} accessibilityRole="radiogroup" accessibilityLabel={heading}>
      {hideHeading ? null : (
        <SectionTitle>{heading}</SectionTitle>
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

export interface CountRowProps {
  label: string;
  caption?: string;
  captionTone?: 'muted' | 'danger';
  /** Tapping the words opens a way to type the number (QR-Log "Verses", GR-Study-log "How long"). */
  onPressText?: () => void;
  /** The screen reader's name and hint for the words when they can be tapped. */
  textLabel?: string;
  textHint?: string;
  /** On a surface card (OP-Log, QR-Log), or straight on the sheet (GR-Study-log, HL-Log-move). */
  surface?: boolean;
  /** The control at the end: a Stepper, or the Add button. */
  children: ReactNode;
}

/**
 * The "label + caption + Stepper" row of a log sheet: the words at the start,
 * the control at the end, at least 56 high (min-height: 56px in the recipes).
 */
export function CountRow({ label, caption, captionTone = 'muted', onPressText, textLabel, textHint, surface = true, children }: CountRowProps) {
  const styles = useStyles();
  const words = (
    <>
      <Text variant="label">{label}</Text>
      {caption ? (
        <Text variant="caption" color={captionTone === 'danger' ? 'danger' : 'inkMuted'} accessibilityRole={captionTone === 'danger' ? 'alert' : undefined}>
          {caption}
        </Text>
      ) : null}
    </>
  );
  return (
    <View style={[styles.countRow, surface && styles.countSurface]}>
      {onPressText ? (
        <Pressable
          style={[styles.countText, styles.countPressable]}
          onPress={onPressText}
          accessibilityRole="button"
          accessibilityLabel={textLabel}
          accessibilityHint={textHint}
        >
          {words}
        </Pressable>
      ) : (
        <View style={styles.countText}>{words}</View>
      )}
      {children}
    </View>
  );
}

/** The privacy line's words (2-patterns.md, Privacy surfaces). */
export const PRIVATE_LINE = 'Only you can see this.';

/** "Only you can see this." with the lock, under a note or a log (2-patterns.md, Privacy surfaces). */
export function PrivateLine({ children = PRIVATE_LINE, align = 'center', style }: { children?: string; align?: 'center' | 'top'; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  return (
    <View style={[styles.private, align === 'top' && styles.privateTop, style]}>
      <Icon name="lock" size={16} color="inkMuted" />
      <Text variant="caption" color="inkMuted" style={styles.privateText}>
        {children}
      </Text>
    </View>
  );
}

/** The longest note the API keeps (every tracking log: notes up to 500). */
export const NOTE_MAX = 500;

/** "Notes can be up to 500 characters. This one is 513." (GR-Study-note-error), or nothing. */
export function noteError(note: string): string | undefined {
  const n = note.trim().length;
  return n > NOTE_MAX ? `Notes can be up to ${NOTE_MAX} characters. This one is ${n}.` : undefined;
}

/**
 * The Note field of a log sheet. Nothing stops typing past 500 characters, so a
 * long note pasted in can be cut down; the field says so (GR-Study-note-error).
 * Save stays enabled, as that design draws it; `useNoteGuard` keeps it from
 * sending. With `privateLine`, the privacy line tucks up under it (OP-Log,
 * FC-Log: margin -space-2 in the recipes).
 */
export const NoteField = forwardRef<
  TextInput,
  {
    value: string;
    onChangeText: (t: string) => void;
    placeholder: string;
    privateLine?: boolean;
  }
>(function NoteField({ value, onChangeText, placeholder, privateLine = false }, ref) {
  const styles = useStyles();
  const field = (
    <TextField ref={ref} label="Note" placeholder={placeholder} multiline value={value} onChangeText={onChangeText} error={noteError(value)} />
  );
  if (!privateLine) return field;
  return (
    <View style={styles.note}>
      {field}
      <PrivateLine />
    </View>
  );
});

/**
 * What a sheet's Save does with a note over 500 (GR-Study-note-error draws Save
 * enabled, with the field's error): it sends nothing. `holds(note)` is true
 * then; the note takes focus, so it can be cut down at once, and a screen
 * reader hears the error. Pass `ref` to the sheet's NoteField.
 *
 *   const note = useNoteGuard();
 *   <Button onPress={() => note.holds(draft.notes) || onSave()}>Save</Button>
 *   <NoteField ref={note.ref} … />
 */
export function useNoteGuard(): { ref: RefObject<TextInput | null>; holds: (note: string) => boolean } {
  const ref = useRef<TextInput>(null);
  const holds = useCallback((note: string): boolean => {
    const error = noteError(note);
    if (!error) return false;
    ref.current?.focus();
    AccessibilityInfo.announceForAccessibility(error);
    return true;
  }, []);
  return { ref, holds };
}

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

/** A caption right under the sheet title ("Saturday 12 December"). */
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
    // 56 in the recipes: the large control height and a step of space
    minHeight: t.size.controlLg + t.space[1],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: t.space[3],
  },
  countSurface: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md, paddingHorizontal: t.space[4] },
  countText: { flex: 1 },
  countPressable: { minHeight: t.size.targetMin, justifyContent: 'center' },
  private: { flexDirection: 'row', alignItems: 'center', gap: t.space[1] },
  privateTop: { alignItems: 'flex-start', gap: t.space[2] },
  privateText: { flexShrink: 1 },
  // The caption tucks up under the field (margin -space-2 in the recipes)
  note: { gap: t.space[2] },
  // Tucked up under the sheet title (margin -space-3 in the recipes)
  sheetCaption: { marginTop: -t.space[3] },
  sheetLead: { marginTop: -t.space[2] },
}));
