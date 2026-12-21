import type { ViewStyle } from 'react-native';

/**
 * How the signed-out and step-by-step screens (AuthScreen, DoneScreen) sit
 * on a wide web window: auth-frame.web.ts. On the phone, and on a phone-width
 * window, they fill the screen as designed, so there is no frame.
 */
export interface AuthFrame {
  /** The scroll content: centres the column in the window. */
  content: ViewStyle;
  /** The column the screen's parts sit in. */
  column: ViewStyle;
  /** The card around the title and form. */
  card: ViewStyle;
  /** Back and the step dots, above the card. */
  nav: ViewStyle;
  /** The footer, at the foot of the card (AuthScreen) or under the words (DoneScreen). */
  footer: ViewStyle;
  /** Show the logo above the column (signed out, where there is no side menu). */
  logo: boolean;
}

export function useAuthFrame(): AuthFrame | null {
  return null;
}
