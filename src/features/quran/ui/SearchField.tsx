import { forwardRef, useState } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';
import { FocusRing } from '@/components/ui/FieldFrame';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { makeStyles, typography, useTheme } from '@/theme';

/** A search box under a page's title: the title says what is searched, so the label is only spoken (pictures 03, 08 and 10). */
export const SearchField = forwardRef<TextInput, Omit<TextInputProps, 'style'> & { label: string }>(function SearchField({ label, value, onChangeText, ...input }, ref) {
  const theme = useTheme();
  const styles = useStyles();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.box}>
      <View style={styles.icon}>
        <Icon name="search" color="inkMuted" />
      </View>
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholderTextColor={theme.colors.inkMuted}
        selectionColor={theme.colors.accent}
        cursorColor={theme.colors.accent}
        keyboardAppearance={theme.isDark ? 'dark' : 'light'}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={styles.input}
        {...input}
      />
      {value ? <IconButton icon="close" label="Clear" onPress={() => onChangeText?.('')} /> : null}
      <FocusRing visible={focused} radius={theme.radius.sm} />
    </View>
  );
});

const useStyles = makeStyles((t) => ({
  box: { flexDirection: 'row', alignItems: 'center', minHeight: 50, borderWidth: 1, borderColor: t.colors.lineStrong, borderRadius: t.radius.sm, backgroundColor: t.colors.surfaceRaised },
  icon: { paddingLeft: t.space[4], paddingRight: t.space[2] },
  input: { ...typography.body, lineHeight: undefined, flex: 1, paddingVertical: t.space[3], paddingRight: t.space[3], color: t.colors.ink },
}));
