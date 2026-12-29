import { router, type Href } from 'expo-router';

/** Back when there is somewhere to go back to; otherwise replace with `fallback`. */
export function goBackOr(fallback: Href): void {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}

/** "Keep my account" (56–63): leave the delete flow, back to Account. */
export function keepAccount(): void {
  if (router.canDismiss()) router.dismissTo('/account');
  else router.replace('/account');
}

/** Settings (ST-Settings): the hub for the profile, account, prayer times, lists and connection. */
export const SETTINGS_HREF = '/settings' as const;

/** Settings › Profile (PR-Profile): name, age and where you live. */
export const EDIT_PROFILE_HREF = '/settings/profile' as const;

/** Where Profile was opened from, when not Settings: its back link says where Back goes. */
export type ProfileFrom = 'prayer-times';

/** Profile opened from Prayer times (Location, "Add your city"): its back link reads Prayer times. */
export const PROFILE_FROM_PRAYER_TIMES_HREF = `${EDIT_PROFILE_HREF}?from=prayer-times` as const;

/** Settings › Connection (SV-Status). */
export const CONNECTION_HREF = '/settings/connection' as const;

/** Settings › Your privacy: what only they can read, and what we can see. */
export const PRIVACY_HREF = '/settings/privacy' as const;

/** Settings › Reminders. */
export const REMINDERS_HREF = '/settings/reminders' as const;

/** Screen time (features/pause; its name is in pause/words.ts): the page, all apps, the question page, and the steps on an iPhone. */
export const PAUSE_HREF = '/settings/pause' as const;
export const PAUSE_APPS_HREF = '/settings/pause-apps' as const;
export const PAUSE_QUESTION_HREF = '/settings/pause-question' as const;
export const PAUSE_STEPS_HREF = '/settings/pause-steps' as const;

/**
 * Where the profile button in the tab screens' top bar goes (TabBar README:
 * Settings and Family live behind it): Settings.
 */
export const PROFILE_HREF: Href = SETTINGS_HREF;
