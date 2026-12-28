import type { View } from 'react-native';

/** See own-touches.ts. */
export function ownTouches(view: View | null, ours: () => boolean): () => void {
  const node = view as unknown as HTMLElement | null;
  if (!node?.addEventListener) return () => undefined;
  const move = (e: TouchEvent) => {
    if (ours() && e.cancelable) e.preventDefault();
  };
  const menu = (e: Event) => e.preventDefault();
  node.addEventListener('touchmove', move, { passive: false });
  node.addEventListener('contextmenu', menu);
  node.style.setProperty('-webkit-touch-callout', 'none');
  return () => {
    node.removeEventListener('touchmove', move);
    node.removeEventListener('contextmenu', menu);
  };
}
