import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { makeStyles } from "@/theme";
import { Dots } from "../ui/Dots";
import { Logo } from "../ui/Logo";
import { useAuthFrame } from "./auth-frame";
import { BackLink } from "./BackLink";
import { ScreenHeader } from "./ScreenHeader";
import { useScreenInsets } from "./screen-insets";

export interface AuthScreenProps {
  /** Shows "Back" at the top left. */
  onBack?: () => void;
  /** The back link's label when it names the parent ("Account" on 56). */
  backLabel?: string;
  /** Step dots in the middle of the nav, e.g. { count: 3, filled: 1, label: 'Step 1 of 3' }. */
  steps?: { count: number; filled: number; label: string };
  overline?: string;
  title: string;
  body?: ReactNode;
  /** The form: fields, buttons, notices (space-5 apart). */
  children?: ReactNode;
  /** Sits at the bottom of the screen (or after the content when it's long). */
  footer?: ReactNode;
  /** Content between the nav and the header, e.g. a notice above the fields is inside children instead. */
  mainStyle?: StyleProp<ViewStyle>;
  /** Accessible name of the nav. */
  navLabel?: string;
  /**
   * The delete-account flow (56–63): the header sits closer to the nav
   * (space-4) and the footer's buttons are space-2 apart.
   */
  flow?: boolean;
  /** Children are separate blocks, space-6 apart, rather than one form (56). */
  sections?: boolean;
}

/**
 * The layout every auth step shares (screens 07–40): a nav with Back and
 * step dots, a header, the form, and a footer pinned to the bottom. The body
 * scrolls and keeps the focused field above the keyboard.
 */
export function AuthScreen({
  onBack,
  backLabel,
  steps,
  overline,
  title,
  body,
  children,
  footer,
  mainStyle,
  navLabel,
  flow,
  sections,
}: AuthScreenProps) {
  const styles = useStyles();
  const insets = useScreenInsets();
  // A wide web window: a centred card (auth-frame.web.ts); none on the phone
  const frame = useAuthFrame();
  return (
    <KeyboardAwareScrollView
      bottomOffset={styles.keyboardGap.marginBottom}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[
        styles.content,
        { paddingBottom: insets.bottom },
        frame?.content,
      ]}
      style={styles.scroll}
    >
      {frame?.logo ? <Logo size={28} /> : null}
      <View style={[styles.column, frame?.column]}>
        <View
          style={[styles.nav, { paddingTop: insets.top }, frame?.nav]}
          accessibilityLabel={navLabel}
          accessibilityRole="toolbar"
        >
          <View style={styles.navStart}>
            {onBack ? <BackLink label={backLabel} onPress={onBack} /> : null}
          </View>
          <View style={styles.navCenter}>
            {steps ? <Dots {...steps} /> : null}
          </View>
          <View style={styles.navEnd} />
        </View>
        <View
          style={[styles.main, flow && styles.mainFlow, mainStyle, frame?.card]}
        >
          <ScreenHeader overline={overline} title={title} body={body} />
          {children ? (
            sections ? (
              children
            ) : (
              <View style={styles.form}>{children}</View>
            )
          ) : null}
        </View>
        {footer ? (
          <View
            style={[styles.footer, flow && styles.footerFlow, frame?.footer]}
          >
            {footer}
          </View>
        ) : null}
      </View>
    </KeyboardAwareScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  scroll: { flex: 1, backgroundColor: t.colors.canvas },
  content: { flexGrow: 1 },
  column: { flexGrow: 1 },
  // A three-column grid: Back, dots centred, an empty end column
  nav: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: t.space[3],
    minHeight: t.size.targetMin,
  },
  navStart: { flex: 1, alignItems: "flex-start" },
  navCenter: { flex: 1, alignItems: "center" },
  navEnd: { flex: 1 },
  main: {
    flexGrow: 1,
    paddingTop: t.space[6],
    paddingHorizontal: t.space[5],
    gap: t.space[6],
  },
  mainFlow: { paddingTop: t.space[4] },
  form: { gap: t.space[5] },
  footer: {
    paddingTop: t.space[4],
    paddingHorizontal: t.space[5],
    gap: t.space[3],
  },
  footerFlow: { gap: t.space[2] },
  keyboardGap: { marginBottom: t.space[4] },
}));
