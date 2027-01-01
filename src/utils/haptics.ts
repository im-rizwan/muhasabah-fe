import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/**
 * The app's one haptics policy (design-system/guide/1-platforms.md):
 *
 * - iOS only. The guide gives haptics to iOS (".light impact when a prayer or
 *   intention is logged; .selection on segmented controls"); on Android a press
 *   answers with its pressed colour alone, and the web has neither. So every
 *   call here does nothing off iOS, and callers don't check the platform.
 *   Three exceptions also buzz on Android: the circles that mark a prayer or a
 *   task done (`mark`), the app's most repeated press, and the dhikr counter
 *   (`count`), where flows/07 gives "a light haptic each tap, a slightly
 *   stronger one each time the circle is full" on every platform, because counting without
 *   looking at the screen is what a tasbih is for. The web has none.
 *   And so does sliding along the day (`pass`, `whole`): the finger covers the
 *   piece it is on. The same goes for every row of choices a finger can glide
 *   along (components/glide), the tab bar first: a tick for each one passed
 *   (`pass`), and a clear one for the one it is let go on or that is tapped
 *   (`land`). Both follow the phone's own setting for touch feedback.
 *   And so does turning to face the Qibla (`facing`): the hand knows it before
 *   the eye does, and someone who can't see the dial needs it.
 * - A log buzzes once. A log is saved by a primary Button, which already gives
 *   the light impact (Button README), so features don't add their own. The logs
 *   made without a Button carry their own: the dhikr counter's circle and the
 *   marks.
 * - `land` belongs to the rows of choices (SegmentedControl, SectionTabs, the
 *   tab bar, Rating, DayStrip, GlideRow), selection ticks to the other choosing
 *   controls (Switch, Stepper, the days of the week).
 *   Nothing buzzes for editing a list, choosing a day or an error.
 */
const enabled = (): boolean => Platform.OS === 'ios';
/** The dhikr counter, the marks and the Qibla: iOS and Android. */
const handEnabled = (): boolean => Platform.OS === 'ios' || Platform.OS === 'android';

export const haptics = {
  /**
   * Marking something done on its circle (Mark: a prayer, a task). On Android
   * too: it's the most repeated and most satisfying press in the app, and it
   * should be felt in the hand on every phone.
   */
  mark(): void {
    if (!handEnabled()) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  },
  /** A light impact: a log saved with a primary Button. */
  light(): void {
    if (!enabled()) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  },
  /**
   * The dhikr counter's tap (flows/07): light each count, a slightly stronger
   * impact each time the circle is full. On Android too (see above).
   */
  count(round: boolean): void {
    if (!handEnabled()) return;
    Haptics.impactAsync(round ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  },
  /** Sliding from one piece of the day to the next, or up one step of an amount: the lightest tick there is, and a deeper one for a prayer. iOS and Android. */
  pass(deep = false): void {
    if (Platform.OS === 'android') Haptics.performAndroidHapticsAsync(deep ? Haptics.AndroidHaptics.Context_Click : Haptics.AndroidHaptics.Clock_Tick).catch(() => undefined);
    else if (enabled()) (deep ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium) : Haptics.selectionAsync()).catch(() => undefined);
  },
  /** A choice is made in a row of them: let go on, or tapped. Clearer than `pass`. iOS and Android. */
  land(): void {
    if (Platform.OS === 'android') Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Context_Click).catch(() => undefined);
    else if (enabled()) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  },
  /** A piece of the day lifts under a finger that rests on it. iOS and Android. */
  held(): void {
    if (Platform.OS === 'android') Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Long_Press).catch(() => undefined);
    else if (enabled()) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid).catch(() => undefined);
  },
  /** Everything for today is done: once, as the day closes up. iOS and Android. */
  whole(): void {
    if (!handEnabled()) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  },
  /** Turned to face the Qibla: once as it begins, on iOS and Android. */
  facing(): void {
    if (!handEnabled()) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
  },
  /** A selection tick, from the choosing controls only. */
  selection(): void {
    if (!enabled()) return;
    Haptics.selectionAsync().catch(() => undefined);
  },
};
