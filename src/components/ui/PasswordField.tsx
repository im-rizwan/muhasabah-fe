import { forwardRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { makeStyles, size as sizes } from '@/theme';
import type { PasswordRequirement } from '@/utils/password-rules';
import { Icon } from './Icon';
import { Text } from './Text';
import { TextField, type TextFieldProps } from './TextField';
import { LIST_ITEM } from '@/components/web/aria';

export interface PasswordFieldProps extends Omit<TextFieldProps, 'label' | 'trailing' | 'below' | 'secureTextEntry'> {
  /** Defaults to "Password". */
  label?: string;
  /** current-password for sign-in, new-password when creating or resetting. */
  autoComplete?: 'current-password' | 'new-password';
  /** Shown before typing, ticked in accent-ink as each is met. */
  requirements?: PasswordRequirement[];
  defaultVisible?: boolean;
}

// .mh-field__toggle: a 44px button 2px in from the end of the field.
const TOGGLE_SIZE = 44;
// .mh-field__reqdot: a 6px dot with 5px side margins, so it lines up with the 16px tick.
const REQ_DOT = 6;
const REQ_DOT_MARGIN = 5;
const REQ_ICON = 16;
const REQ_GAP = 6;

/**
 * Password input with show/hide and optional live requirements. No confirm
 * field (reveal is kinder and as safe) and paste is never blocked.
 */
export const PasswordField = forwardRef<TextInput, PasswordFieldProps>(function PasswordField(
  { label = 'Password', autoComplete = 'current-password', requirements, defaultVisible = false, ...rest },
  ref
) {
  const styles = useStyles();
  const [visible, setVisible] = useState(defaultVisible);
  const isNew = autoComplete === 'new-password';

  const toggle = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={visible ? 'Hide password' : 'Show password'}
      accessibilityState={{ selected: visible }}
      onPress={() => setVisible((v) => !v)}
      hitSlop={(sizes.targetMin - TOGGLE_SIZE) / 2}
      style={styles.toggle}
    >
      <Icon name={visible ? 'eye-off' : 'eye'} size={sizes.iconSm} color="inkMuted" />
    </Pressable>
  );

  const reqs = requirements?.length ? (
    <View style={styles.reqs} accessibilityRole="list">
      {requirements.map((r) => (
        <View
          key={r.label}
          style={styles.req}
          {...LIST_ITEM}
          accessible
          accessibilityLabel={`${r.label}, ${r.met ? 'done' : 'not yet'}`}
        >
          {r.met ? <Icon name="check" size={REQ_ICON} color="accentInk" /> : <View style={styles.dot} />}
          <Text variant="caption" color={r.met ? 'accentInk' : 'inkMuted'} style={styles.reqText}>
            {r.label}
          </Text>
        </View>
      ))}
    </View>
  ) : null;

  return (
    <TextField
      ref={ref}
      label={label}
      secureTextEntry={!visible}
      autoComplete={autoComplete}
      textContentType={isNew ? 'newPassword' : 'password'}
      passwordRules={isNew ? 'minlength: 8; required: lower; required: upper; required: digit; required: special;' : undefined}
      autoCapitalize="none"
      autoCorrect={false}
      spellCheck={false}
      trailing={toggle}
      below={reqs}
      {...rest}
    />
  );
});

const useStyles = makeStyles((t) => ({
  toggle: {
    width: TOGGLE_SIZE,
    height: TOGGLE_SIZE,
    borderRadius: t.radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // A two-column grid: row gap space-1, column gap space-3
  reqs: { flexDirection: 'row', flexWrap: 'wrap', rowGap: t.space[1], columnGap: t.space[3] },
  req: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: REQ_GAP,
    flexBasis: '45%',
    flexGrow: 1,
  },
  reqText: { flexShrink: 1 },
  dot: {
    flexShrink: 0,
    width: REQ_DOT,
    height: REQ_DOT,
    marginHorizontal: REQ_DOT_MARGIN,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.lineStrong,
  },
}));
