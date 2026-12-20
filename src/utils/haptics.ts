import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/**
 * The app's one haptics policy (design-system/guide/1-platforms.md):
 *
 * - iOS only. The guide gives haptics to iOS (".light impact when a prayer or
 *   intention is logged; .selection on segmented controls"); on Android a press
 *   answers with an accent ripple instead, and the web has neither. So every
 *   call here does nothing off iOS, and callers don't check the platform.
 *   The one exception is the dhikr counter (`count`): flows/07 gives it "a
 *   light haptic each tap, a slightly stronger one at every 33" on every
 *   platform, because counting without looking at the screen is what a tasbih
 *   is for. So it buzzes on Android too (not on the web, which has none).
 * - A log buzzes once. A log is saved by a primary Button, which already gives
 *   the light impact (Button README), so features don't add their own. The one
 *   log made without a Button is the dhikr counter's circle (flows/07: light
 *   each tap, a little stronger at every 33); PrayerLog's mark is its own
 *   logging control.
 * - Selection ticks belong to the choosing controls (SegmentedControl,
 *   SectionTabs, the tab bar, Switch, Stepper, Rating, DayStrip, Chip).
 *   Nothing buzzes for editing a list, choosing a day or an error.
 */
const enabled = (): boolean => Platform.OS === 'ios';
/** The dhikr counter's exception: iOS and Android. */
const countEnabled = (): boolean => Platform.OS === 'ios' || Platform.OS === 'android';

export const haptics = {
  /** A light impact: a log saved (primary Button, PrayerLog). */
  light(): void {
    if (!enabled()) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  },
  /**
   * The dhikr counter's tap (flows/07): light each count, a slightly stronger
   * impact at every round of 33. On Android too (see above).
   */
  count(round: boolean): void {
    if (!countEnabled()) return;
    Haptics.impactAsync(round ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  },
  /** A selection tick, from the choosing controls only. */
  selection(): void {
    if (!enabled()) return;
    Haptics.selectionAsync().catch(() => undefined);
  },
};
