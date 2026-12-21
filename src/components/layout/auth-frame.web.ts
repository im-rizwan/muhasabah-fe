import { useSegments } from 'expo-router';
import { useBreakpoint } from '@/components/web/breakpoints';
import { useTheme } from '@/theme';
import type { AuthFrame } from './auth-frame';

export type { AuthFrame } from './auth-frame';

/** web-build/PLAN.md, B1: a card 440 wide, centred on `canvas`. */
const CARD_WIDTH = 440;

/**
 * From bp-medium the signed-out and step-by-step screens become a centred
 * card on `canvas` (guide 1, Web: "Screens stay on canvas with surface
 * cards"): the logo above it when signed out (no side menu then), Back and
 * the step dots just above the card, and the footer's actions closing the card.
 * Phone-width windows keep the phone layout.
 */
export function useAuthFrame(): AuthFrame | null {
  const bp = useBreakpoint();
  const t = useTheme();
  const segments = useSegments();
  if (bp === 'compact') return null;
  const insideApp = segments[0] === '(app)';
  return {
    content: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: t.space[6],
      paddingVertical: t.space[10],
      gap: t.space[8],
    },
    column: { width: '100%', maxWidth: CARD_WIDTH, flexGrow: 0, flexShrink: 0, flexBasis: 'auto', gap: t.space[3] },
    card: {
      flexGrow: 0,
      flexShrink: 0,
      flexBasis: 'auto',
      backgroundColor: t.colors.surface,
      // Card README: surface on canvas with a line hairline and radius-md
      borderRadius: t.radius.md,
      borderWidth: 1,
      borderColor: t.colors.line,
      // space-8, wider than Card's space-6: a whole screen's form sits in it, as a dialog's does
      paddingHorizontal: t.space[8],
      paddingTop: t.space[8],
      paddingBottom: t.space[8],
    },
    // The Back link's own padding and the chevron's inset (about space-3) pulled back, so the chevron lines up with the card's edge
    nav: { paddingHorizontal: 0, paddingTop: 0, minHeight: 0, marginHorizontal: -t.space[3] },
    footer: { paddingHorizontal: 0, paddingTop: 0 },
    logo: !insideApp,
  };
}
