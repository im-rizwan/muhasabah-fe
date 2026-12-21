import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { makeStyles } from '@/theme';
import { Enter } from '../motion/Enter';
import { Icon, type IconName } from '../ui/Icon';
import { Logo } from '../ui/Logo';
import { Text } from '../ui/Text';
import { useAuthFrame } from './auth-frame';
import { useScreenInsets } from './screen-insets';

export interface DoneScreenProps {
  icon?: IconName;
  /** Replaces the icon circle (screen 64 uses a Motif). */
  art?: ReactNode;
  title: string;
  body: ReactNode;
  /** Buttons (and step dots) at the bottom. */
  footer?: ReactNode;
}

// The done screens' icon: a 72pt accent-soft circle around a 32pt icon.
const BADGE = 72;
const BADGE_ICON = 32;

/** A quiet confirmation (screens 18, 41, 64): centred badge and words, action at the bottom. */
export function DoneScreen({ icon = 'check', art, title, body, footer }: DoneScreenProps) {
  const styles = useStyles();
  const insets = useScreenInsets();
  // A wide web window: the same centred card as the sign-in steps (auth-frame.web.ts)
  const frame = useAuthFrame();
  const content = (
    <>
      {frame?.logo ? <Logo size={28} /> : null}
      <View style={[styles.column, frame?.column, frame?.card, frame && styles.card]}>
        <View style={[styles.main, art ? styles.mainArt : undefined, frame && styles.mainInCard]}>
          <Enter index={0} style={art ? styles.art : undefined}>
            {art ?? (
              <View style={styles.badge}>
                <Icon name={icon} size={BADGE_ICON} color="accentInk" />
              </View>
            )}
          </Enter>
          <Enter index={1} style={styles.text}>
            <Text variant="title1" align="center" accessibilityRole="header">
              {title}
            </Text>
            <Text color="inkMuted" align="center">
              {body}
            </Text>
          </Enter>
        </View>
        {footer ? (
          <Enter index={2} style={[styles.footer, frame?.footer]}>
            {footer}
          </Enter>
        ) : null}
      </View>
    </>
  );
  // A wide web window: the card scrolls with the window when the window is short
  return frame ? (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.scrollContent, frame.content]}>
      {content}
    </ScrollView>
  ) : (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>{content}</View>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.colors.canvas },
  main: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: t.space[6], paddingHorizontal: t.space[6] },
  // Screen 64: the motif sits space-8 above the words
  mainArt: { gap: t.space[8] },
  art: { alignSelf: 'stretch' },
  badge: {
    width: BADGE,
    height: BADGE,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  column: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  // In the web card the content sets the height, and the action sits space-8 under the words
  card: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', gap: t.space[8] },
  mainInCard: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', paddingHorizontal: 0 },
  text: { gap: t.space[2] },
  footer: { paddingTop: t.space[4], paddingHorizontal: t.space[5], gap: t.space[3] },
}));
