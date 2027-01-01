import { Children, isValidElement, cloneElement, type ReactElement, type ReactNode } from 'react';
import { Pressable, View, type PressableProps } from 'react-native';
import { makeStyles, size as sizes } from '@/theme';
import { Icon, type IconName } from './Icon';
import { SectionTitle } from './SectionTitle';
import { Text } from './Text';
import { isHovered, usePressFade } from '@/components/web/hover';

// .mh-row: at least 52px (target-min plus breathing room). .mh-row__value is 15/20.
const ROW_MIN_HEIGHT = 52;
const VALUE_TEXT = 15;
const VALUE_LINE = 20;

export interface ListGroupProps {
  children: ReactNode;
  /** The section's heading above the group (SectionTitle). */
  title?: string;
  /** A quiet control beside the heading. */
  action?: ReactNode;
  /** Explains consequences in plain words. */
  footer?: string;
}

/** A titled group of ListRows on a surface card (inset grouped list). */
export function ListGroup({ children, title, action, footer }: ListGroupProps) {
  const styles = useStyles();
  const rows = Children.toArray(children).filter(isValidElement) as ReactElement<ListRowProps>[];
  return (
    <View style={styles.group}>
      {title ? (
        <SectionTitle action={action}>{title}</SectionTitle>
      ) : null}
      <View style={styles.rows}>
        {rows.map((row, i) => cloneElement(row, { key: row.key ?? i, divider: i > 0 }))}
      </View>
      {footer ? (
        <Text variant="caption" color="inkMuted" style={styles.footer}>
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

export interface ListRowProps {
  title: string;
  subtitle?: string;
  icon?: IconName;
  /** Something small at the start in place of the icon, e.g. the day in a history. */
  lead?: ReactNode;
  /** What a screen reader says for `lead`. */
  spokenLead?: string;
  /** Trailing value, e.g. a count. */
  value?: string;
  /** A trailing control such as a Switch. */
  trailing?: ReactNode;
  /** An arrow at the end: there when a press opens something. False for one that does something at once (Copy). */
  chevron?: boolean;
  onPress?: () => void;
  /**
   * action: the last row of a list, which adds to it ("Add a task"); accent
   * words, no chevron. danger: an irreversible action such as Delete account;
   * keep it alone, last.
   */
  tone?: 'default' | 'action' | 'danger';
  accessibilityHint?: string;
  /** What a screen reader can do with it besides pressing it (DragList). */
  accessibilityActions?: PressableProps['accessibilityActions'];
  onAccessibilityAction?: PressableProps['onAccessibilityAction'];
  /** Set by ListGroup: draws the hairline above every row but the first. */
  divider?: boolean;
}

/**
 * What a screen reader says for a row that opens something: the title, then
 * the subtitle and the value as drawn ("Prayer times, Calculated for Pune").
 * A Pressable reads as one element, so anything left out here is never heard.
 */
export function rowLabel(title: string, subtitle?: string, value?: string, lead?: string): string {
  return [title, subtitle, value, lead].filter(Boolean).join(', ');
}

/** One row in a ListGroup. Titles wrap rather than truncate at large text sizes. */
export function ListRow({ title, subtitle, icon, lead, spokenLead, value, trailing, chevron, onPress, tone = 'default', accessibilityHint, accessibilityActions, onAccessibilityAction, divider }: ListRowProps) {
  const styles = useStyles();
  const fade = usePressFade();
  const fg = tone === 'danger' ? 'danger' : tone === 'action' ? 'accent' : 'ink';
  const content = (
    <>
      {lead}
      {icon ? <Icon name={icon} size={sizes.iconSm} color={tone === 'danger' ? 'danger' : 'accent'} /> : null}
      <View style={styles.text}>
        <Text color={fg} weight={tone === 'action' ? 500 : undefined}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" color="inkMuted">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? <Text style={styles.value}>{value}</Text> : null}
      {trailing}
      {(chevron ?? (!!onPress && tone !== 'action')) ? (
        <Icon name="chevron-right" size={sizes.iconSm} color="inkMuted" />
      ) : null}
    </>
  );

  if (!onPress) {
    return <View style={[styles.row, divider && styles.divider]}>{content}</View>;
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rowLabel(title, subtitle, value, spokenLead)}
      accessibilityHint={accessibilityHint}
      accessibilityActions={accessibilityActions}
      onAccessibilityAction={onAccessibilityAction}
      onPress={onPress}
      style={(state) => [styles.row, fade, divider && styles.divider, (state.pressed || isHovered(state)) && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  group: { alignSelf: 'stretch', gap: t.space[2] },
  rows: {
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.line,
    borderRadius: t.radius.md,
    overflow: 'hidden',
  },
  footer: { paddingHorizontal: t.space[1] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    minHeight: ROW_MIN_HEIGHT,
    paddingVertical: t.space[3],
    paddingHorizontal: t.space[4],
  },
  divider: { borderTopWidth: 1, borderTopColor: t.colors.line },
  pressed: { backgroundColor: t.colors.surfaceSunken },
  text: { flex: 1, minWidth: 0 },
  value: { flexShrink: 1, maxWidth: '50%', textAlign: 'right', fontSize: VALUE_TEXT, lineHeight: VALUE_LINE, color: t.colors.inkMuted },
}));
