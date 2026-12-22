import { forwardRef } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { makeStyles, size as sizes, typography } from '@/theme';
import { FieldFrame } from './FieldFrame';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export interface SelectFieldProps {
  label: string;
  /** The chosen value's text. */
  value?: string;
  placeholder?: string;
  /** Opens the chooser (a Sheet, menu or native picker). */
  onPress?: () => void;
  icon?: IconName;
  helper?: string;
  error?: string;
  disabled?: boolean;
}

const INPUT_PADDING_Y = 10;
const BORDER = 1;

/** A field that opens a chooser instead of a keyboard. Styled like a TextField. */
export const SelectField = forwardRef<View, SelectFieldProps>(function SelectField(
  { label, value, placeholder = 'Choose', onPress, icon, helper, error, disabled },
  ref
) {
  const styles = useStyles();
  return (
    <FieldFrame label={label} helper={helper} error={error}>
      <Pressable
        ref={ref}
        accessibilityRole={Platform.OS === 'web' ? 'button' : 'combobox'}
        accessibilityLabel={label}
        accessibilityValue={{ text: value ?? placeholder }}
        accessibilityHint={error || helper}
        accessibilityState={{ disabled: !!disabled, expanded: false }}
        disabled={disabled}
        onPress={onPress}
        style={[styles.select, !!error && styles.error]}
      >
        {icon ? <Icon name={icon} size={sizes.iconSm} color="inkMuted" /> : null}
        <Text style={styles.value} color={value ? 'ink' : 'inkMuted'} numberOfLines={2} tabular={icon === 'clock'}>
          {value || placeholder}
        </Text>
        <Icon name="chevron-down" size={sizes.iconSm} color="inkMuted" />
      </Pressable>
    </FieldFrame>
  );
});

const useStyles = makeStyles((t) => ({
  select: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2],
    minHeight: (typography.body.lineHeight as number) + INPUT_PADDING_Y * 2 + BORDER * 2,
    paddingVertical: INPUT_PADDING_Y,
    paddingHorizontal: t.space[4],
    backgroundColor: t.colors.surfaceRaised,
    borderWidth: BORDER,
    borderColor: t.colors.lineStrong,
    borderRadius: t.radius.sm,
  },
  error: { borderColor: t.colors.danger },
  value: { flex: 1, minWidth: 0 },
}));
