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

/** Settings › Connection (SV-Status). */
export const CONNECTION_HREF = '/settings/connection' as const;

/**
 * Where the profile button in the tab screens' top bar goes (TabBar README:
 * Settings and Family live behind it): Settings.
 */
export const PROFILE_HREF: Href = SETTINGS_HREF;
