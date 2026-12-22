import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { fontFace, makeStyles, size as sizes, useTheme, type Theme } from '@/theme';
import { RIPPLE_ON_SURFACE, withAlpha } from '@/utils/color';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { hasChildren, hasTextChildren } from './textChildren';

export type ReturnBannerTone = 'return' | 'sacred' | 'neutral';

export interface ReturnBannerProps {
  /** Short, in the serif: "Welcome back". */
  title: string;
  /** One or two sentences. Never mention how many days were missed. */
  children?: ReactNode;
  /** One small button: primary for `return`, secondary otherwise. */
  actionLabel?: string;
  onAction?: () => void;
  /** Your own element in place of the small button. */
  action?: ReactNode;
  /** return (default) welcomes someone back; sacred marks sacred time in dawn; neutral is a plain notice. */
  tone?: ReturnBannerTone;
  /** Default moon for sacred, intention otherwise. */
  icon?: IconName;
  /** Shows a Dismiss button. Let the banner be dismissed for the day. */
  onDismiss?: () => void;
}

// .mh-banner__title: serif 21/28 in 500 (between title-2 and headline; no token).
const TITLE_TEXT = 21;
const TITLE_LINE = 28;
// .mh-banner__icon sits 2px lower to meet the title's first line.
const ICON_NUDGE = 2;
// .mh-banner .mh-iconbtn pulls the 48px dismiss target 12px into the padding.
const DISMISS_PULL = -12;

export function bannerTones(theme: Theme, tone: ReturnBannerTone) {
  const c = theme.colors;
  switch (tone) {
    case 'sacred':
      return { bg: c.dawnSoft, fg: c.ink, icon: c.dawn, border: 'transparent', pressed: c.surfaceSunken };
    case 'neutral':
      // The neutral banner already sits on surface, so a press goes one step darker.
      return { bg: c.surface, fg: c.ink, icon: c.ink, border: c.line, pressed: c.surfaceSunken };
    case 'return':
    default:
      return { bg: c.accentSoft, fg: c.accentInk, icon: c.accentInk, border: 'transparent', pressed: c.surfaceSunken };
  }
}

/**
 * A gentle, dismissible message at the top of Today: welcoming someone back
 * (return), marking sacred time (sacred) or a neutral notice. One at a time;
 * never for errors.
 */
export function ReturnBanner({
  title,
  children,
  actionLabel,
  onAction,
  action,
  tone = 'return',
  icon,
  onDismiss,
}: ReturnBannerProps) {
  const theme = useTheme();
  const styles = useStyles();
  const p = bannerTones(theme, tone);

  return (
    <View
      style={[styles.banner, { backgroundColor: p.bg, borderColor: p.border }]}
      accessibilityRole="summary"
      accessibilityLiveRegion="polite"
    >
      <View style={styles.icon}>
        <Icon name={icon ?? (tone === 'sacred' ? 'moon' : 'intention')} rawColor={p.icon} />
      </View>
      <View style={styles.text}>
        <Text accessibilityRole="header" style={[styles.title, { color: p.fg }]}>
          {title}
        </Text>
        {hasChildren(children) ? (
          hasTextChildren(children) ? <Text style={{ color: p.fg }}>{children}</Text> : children
        ) : null}
        {action ? (
          <View style={styles.action}>{action}</View>
        ) : actionLabel ? (
          <View style={styles.action}>
            <Button variant={tone === 'return' ? 'primary' : 'secondary'} size="sm" onPress={onAction}>
              {actionLabel}
            </Button>
          </View>
        ) : null}
      </View>
      {onDismiss ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
          onPress={onDismiss}
          android_ripple={{ color: withAlpha(theme.colors.accent, RIPPLE_ON_SURFACE), borderless: true }}
          style={({ pressed }) => [styles.dismiss, pressed && { backgroundColor: p.pressed }]}
        >
          <Icon name="close" rawColor={p.fg} />
        </Pressable>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    alignSelf: 'stretch',
    gap: t.space[4],
    paddingVertical: t.space[5],
    paddingHorizontal: t.space[6],
    borderRadius: t.radius.md,
    borderWidth: 1,
  },
  icon: { marginTop: ICON_NUDGE },
  text: { flex: 1, minWidth: 0, gap: t.space[1] },
  title: { fontFamily: fontFace('serif', 500), fontSize: TITLE_TEXT, lineHeight: TITLE_LINE },
  action: { marginTop: t.space[3] },
  dismiss: {
    width: sizes.targetMin,
    height: sizes.targetMin,
    borderRadius: t.radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: DISMISS_PULL,
    marginRight: DISMISS_PULL,
  },
}));
