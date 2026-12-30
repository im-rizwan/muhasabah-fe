import type { View } from 'react-native';
import type { Spread } from './own-touches';

/** What Safari tells of two fingers on a trackpad. */
type SafariGesture = UIEvent & { scale: number; clientX: number; clientY: number };
/** A trackpad says nothing when the fingers go: they have when nothing has come for this long. */
const GONE_MS = 180;
/** A trackpad is one step at a time: how far a pinch on it goes differs from one to the next. */
const ONE_STEP = 1.75;
const oneStep = (apart: number): number => Math.max(1 / ONE_STEP, Math.min(ONE_STEP, apart));
/** How much of the wheel is how far apart: the browsers' own feel for zooming a page. */
const PER_WHEEL = 0.01;

/** See own-touches.ts. */
export function ownTouches(view: View | null, ours: () => boolean, spread?: Spread): () => void {
  const node = view as unknown as HTMLElement | null;
  if (!node?.addEventListener) return () => undefined;
  const move = (e: TouchEvent) => {
    if (ours() && e.cancelable) e.preventDefault();
  };
  const menu = (e: Event) => e.preventDefault();
  const button = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) e.stopImmediatePropagation();
  };

  let apart = 0;
  let at = { x: 0, y: 0 };
  let gone: ReturnType<typeof setTimeout> | undefined;
  const begin = (e: { clientX: number; clientY: number }) => {
    const box = node.getBoundingClientRect();
    apart = 1;
    at = { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const end = () => {
    if (!apart) return;
    clearTimeout(gone);
    spread?.(apart, at.x, at.y, true);
    apart = 0;
  };
  const wheel = (e: WheelEvent) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    if (!apart) begin(e);
    apart = oneStep(apart * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * PER_WHEEL));
    spread?.(apart, at.x, at.y, false);
    clearTimeout(gone);
    gone = setTimeout(end, GONE_MS);
  };
  // Safari has words of its own for a trackpad; on a touch screen the fingers themselves are heard
  const gesture = (e: Event) => {
    e.preventDefault();
    if (ours()) return;
    const g = e as SafariGesture;
    if (e.type === 'gesturestart') begin(g);
    if (!apart) return;
    apart = oneStep(g.scale);
    if (e.type === 'gestureend') end();
    else spread?.(apart, at.x, at.y, false);
  };

  node.addEventListener('pointerdown', button, { capture: true });
  node.addEventListener('touchmove', move, { passive: false });
  node.addEventListener('contextmenu', menu);
  if (spread) node.addEventListener('wheel', wheel, { passive: false });
  if (spread) for (const type of ['gesturestart', 'gesturechange', 'gestureend']) node.addEventListener(type, gesture);
  node.style.setProperty('-webkit-touch-callout', 'none');
  return () => {
    clearTimeout(gone);
    node.removeEventListener('pointerdown', button, { capture: true });
    node.removeEventListener('touchmove', move);
    node.removeEventListener('contextmenu', menu);
    node.removeEventListener('wheel', wheel);
    for (const type of ['gesturestart', 'gesturechange', 'gestureend']) node.removeEventListener(type, gesture);
  };
}
