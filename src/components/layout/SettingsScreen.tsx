import type { ReactNode } from 'react';
import { View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { makeStyles } from '@/theme';
import { BackLink } from './BackLink';
import { ScreenHeader } from './ScreenHeader';
import { useScreenInsets } from './screen-insets';
import { useWebColumn } from './web-column';

export interface SettingsScreenProps {
  /** The parent screen's name: "Settings" or "Account". */
  backLabel: string;
  onBack: () => void;
  overline?: string;
  title?: string;
  body?: ReactNode;
  /** Content below the header, space-6 apart. */
  children?: ReactNode;
  /** Gap inside the form block (space-5 for forms). Children are wrapped when set. */
  form?: boolean;
  /** Content pinned under everything (e.g. delete flow footer). */
  footer?: ReactNode;
}

/**
 * The layout of account screens (42–53, 56–63, 65–71): a back link to the
 * parent, then header and content in one column, space-6 apart.
 */
export function SettingsScreen({ backLabel, onBack, overline, title, body, children, form, footer }: SettingsScreenProps) {
  const styles = useStyles();
  const insets = useScreenInsets();
  const column = useWebColumn('reading');
  return (
    <KeyboardAwareScrollView
      bottomOffset={styles.keyboardGap.marginBottom}
      keyboardShouldPersistTaps="handled"
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingTop: column.top ?? insets.top, paddingBottom: insets.bottom }, column.container]}
    >
      <View style={styles.nav}>
        <BackLink label={backLabel} onPress={onBack} inset="settings" />
      </View>
      {title ? <ScreenHeader overline={overline} title={title} body={body} /> : null}
      {form ? <View style={styles.form}>{children}</View> : children}
      {footer ? (
        <>
          {/* On the phone the footer sits at the foot of the screen; on wide web windows it follows the form */}
          <View style={column.wide ? styles.gapOnly : styles.spacer} />
          <View style={styles.footer}>{footer}</View>
        </>
      ) : null}
    </KeyboardAwareScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  scroll: { flex: 1, backgroundColor: t.colors.canvas },
  content: { flexGrow: 1, paddingHorizontal: t.space[5], gap: t.space[6] },
  nav: { marginHorizontal: -t.space[2] },
  form: { gap: t.space[5] },
  spacer: { flexGrow: 1, marginTop: -t.space[6] },
  gapOnly: { height: t.space[2], marginTop: -t.space[6] },
  footer: { gap: t.space[3] },
  keyboardGap: { marginBottom: t.space[4] },
}));
