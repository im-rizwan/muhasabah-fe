import type { View } from 'react-native';

/** Phones cancel the press under a finger that glides away by themselves. */
export interface SpentClick {
  /** A finger or a mouse has just let go of a glide: the click that belongs to it is nobody's press. */
  spent: () => void;
  stop: () => void;
}

/** See spent-click.web.ts. */
export function spentClick(_view: View | null): SpentClick {
  return { spent: () => undefined, stop: () => undefined };
}
