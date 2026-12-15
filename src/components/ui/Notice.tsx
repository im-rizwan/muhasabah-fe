import { forwardRef, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { fontFace, makeStyles, size as sizes, useTheme } from '@/theme';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type NoticeTone = 'neutral' | 'danger' | 'success';

export interface NoticeProps {
  title?: string;
  /** One or two sentences. */
  children?: ReactNode;
  /** neutral default; danger for genuine errors only; success for confirmations. */
  tone?: NoticeTone;
  icon?: IconName;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}

// .mh-notice__title / __body: 15/22. .mh-notice__action: 15/20, min 32px tall.
const NOTICE_TEXT = 15;
const NOTICE_LINE = 22;
const ACTION_LINE = 20;
const ACTION_MIN_HEIGHT = 32;

const DEFAULT_ICON: Record<NoticeTone, IconName> = { danger: 'alert', success: 'check', neutral: 'bell' };

/**
 * An inline message beside what it's about: a server error with a way
 * forward, a confirmation, or a neutral explanation. Danger notices are
 * announced as alerts; the rest politely.
 */
export const Notice = forwardRef<View, NoticeProps>(function Notice(
  { title, children, tone = 'neutral', icon, actionLabel, onAction, secondaryLabel, onSecondary },
  ref
) {
  const theme = useTheme();
  const styles = useStyles();
  const iconColor = tone === 'danger' ? 'danger' : tone === 'success' ? 'accentInk' : 'inkMuted';
  const actionColor = tone === 'danger' ? theme.colors.ink : theme.colors.accent;

  const action = (label: string, onPress?: () => void) => (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={(sizes.targetMin - ACTION_MIN_HEIGHT) / 2}
      style={styles.action}
    >
      <Text style={[styles.actionText, { color: actionColor }]}>{label}</Text>
    </Pressable>
  );

  return (
    <View
      ref={ref}
      style={[styles.notice, tone === 'danger' && styles.danger, tone === 'success' && styles.success]}
      accessibilityRole={tone === 'danger' ? 'alert' : 'summary'}
      accessibilityLiveRegion={tone === 'danger' ? 'assertive' : 'polite'}
    >
      <View style={styles.icon}>
        <Icon name={icon ?? DEFAULT_ICON[tone]} size={sizes.iconSm} color={iconColor} />
      </View>
      <View style={styles.text}>
        {title ? <Text style={styles.title}>{title}</Text> : null}
        {children ? <Text style={styles.body}>{children}</Text> : null}
        {actionLabel || secondaryLabel ? (
          <View style={styles.actions}>
            {actionLabel ? action(actionLabel, onAction) : null}
            {secondaryLabel ? action(secondaryLabel, onSecondary) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
});

const useStyles = makeStyles((t) => ({
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: t.space[3],
    padding: t.space[4],
    borderRadius: t.radius.md,
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.line,
    alignSelf: 'stretch',
  },
  danger: { backgroundColor: t.colors.dangerSoft, borderColor: 'transparent' },
  success: { backgroundColor: t.colors.accentSoft, borderColor: 'transparent' },
  icon: { paddingTop: 1 },
  text: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontFamily: fontFace('sans', 600), fontSize: NOTICE_TEXT, lineHeight: NOTICE_LINE, color: t.colors.ink },
  body: { fontFamily: fontFace('sans', 400), fontSize: NOTICE_TEXT, lineHeight: NOTICE_LINE, color: t.colors.ink },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[4], marginTop: t.space[2] },
  action: { minHeight: ACTION_MIN_HEIGHT, justifyContent: 'center' },
  actionText: {
    fontFamily: fontFace('sans', 600),
    fontSize: NOTICE_TEXT,
    lineHeight: ACTION_LINE,
    textDecorationLine: 'underline',
  },
}));
