import type { ReactNode } from 'react';
import { View } from 'react-native';
import { makeStyles } from '@/theme';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { hasChildren, hasTextChildren } from './textChildren';

export interface EmptyStateProps {
  /** An invitation, in the serif: "Your first reflection". */
  title: string;
  /** One or two sentences that explain the space and reassure. */
  children?: ReactNode;
  /** Shown in a soft circle. Default journal. */
  icon?: IconName;
  /** One first step, usually a Button. */
  action?: ReactNode;
}

// .mh-empty: at most 400px wide; the icon sits in a 64px circle at 28px.
const MAX_WIDTH = 400;
const ICON_CIRCLE = 64;
const ICON_SIZE = 28;

/** What a screen says before there is anything in it, with one first step. */
export function EmptyState({ title, children, icon = 'journal', action }: EmptyStateProps) {
  const styles = useStyles();
  return (
    <View style={styles.empty}>
      <View style={styles.icon}>
        <Icon name={icon} size={ICON_SIZE} color="accent" />
      </View>
      <Text variant="title2" align="center" accessibilityRole="header">
        {title}
      </Text>
      {hasChildren(children) ? (
        hasTextChildren(children) ? (
          <Text color="inkMuted" align="center" style={styles.body}>
            {children}
          </Text>
        ) : (
          <View style={styles.body}>{children}</View>
        )
      ) : null}
      {action ?? null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  empty: {
    alignItems: 'center',
    alignSelf: 'center',
    width: '100%',
    maxWidth: MAX_WIDTH,
    gap: t.space[3],
    paddingVertical: t.space[10],
    paddingHorizontal: t.space[6],
  },
  icon: {
    width: ICON_CIRCLE,
    height: ICON_CIRCLE,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: t.space[2],
  },
  body: { marginBottom: t.space[3] },
}));
