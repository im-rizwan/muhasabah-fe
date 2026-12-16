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
