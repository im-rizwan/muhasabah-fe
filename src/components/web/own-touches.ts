import type { View } from 'react-native';

/**
 * In a browser a finger that is held on a view and then moved would scroll the
 * page, or bring up the browser's own menu. This keeps both from a view whose
 * hand has taken hold of something (`ours`). Phones have nothing to keep
 * (own-touches.web.ts).
 */
export function ownTouches(_view: View | null, _ours: () => boolean): () => void {
  return () => undefined;
}
