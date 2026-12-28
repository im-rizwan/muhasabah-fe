import type { View } from 'react-native';

/**
 * In a browser a finger that is held on a view and then moved would scroll the
 * page, or bring up the browser's own menu. This keeps both from a view whose
 * hand has taken hold of something (`ours`), and only the left button of a
 * mouse is a finger. `spread` hears two fingers on a trackpad, or the wheel
 * with Ctrl: how many times further apart they are than when they began, where,
 * and that they have gone. Phones have nothing to keep (own-touches.web.ts).
 */
export type Spread = (apart: number, x: number, y: number, done: boolean) => void;
export function ownTouches(_view: View | null, _ours: () => boolean, _spread?: Spread): () => void {
  return () => undefined;
}
