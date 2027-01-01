import type { View } from 'react-native';
import type { SpentClick } from './spent-click';

/**
 * A browser sends a click after a mouse that was pressed on one thing and let go on another. Safari gives it to the
 * first, and it can come late, once the page that was just opened is drawn. It is taken out before anything hears it.
 * A press of a key (a click of nothing) and whatever begins with a new press are left alone.
 */
export function spentClick(view: View | null): SpentClick {
  const node = view as unknown as HTMLElement | null;
  if (!node?.addEventListener) return { spent: () => undefined, stop: () => undefined };
  let waits = false;
  const down = () => {
    waits = false;
  };
  const click = (e: MouseEvent) => {
    if (!waits || e.detail === 0) return;
    waits = false;
    e.stopPropagation();
    e.preventDefault();
  };
  node.addEventListener('pointerdown', down, { capture: true });
  node.addEventListener('click', click, { capture: true });
  return {
    spent: () => {
      waits = true;
    },
    stop: () => {
      node.removeEventListener('pointerdown', down, { capture: true });
      node.removeEventListener('click', click, { capture: true });
    },
  };
}
