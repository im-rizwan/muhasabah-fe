import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** The DOM node behind a react-native-web View ref. */
export function domNode(ref: RefObject<unknown>): HTMLElement | null {
  const node = ref.current as unknown;
  return typeof HTMLElement !== 'undefined' && node instanceof HTMLElement ? node : null;
}

function focusables(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => {
    if (el.closest('[aria-hidden="true"]')) return false;
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
  });
}

/**
 * While `active`, keeps keyboard focus inside `ref` (Tab and Shift+Tab wrap),
 * closes on Escape, moves focus in when it opens and gives it back to whatever
 * had it before when it closes (guide 3: "Sheets trap focus and return it on
 * close"). Web only: callers render on web.
 */
/** Open traps, newest last: only the newest one (the overlay on top) answers keys. */
const openTraps: object[] = [];

export function useFocusTrap(ref: RefObject<unknown>, active: boolean, onEscape?: () => void): void {
  const escape = useRef(onEscape);
  escape.current = onEscape;
  useEffect(() => {
    if (!active || typeof document === 'undefined') return undefined;
    const me = {};
    openTraps.push(me);
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = domNode(ref);
    // After the frame that mounts the content, so its controls exist
    const raf = requestAnimationFrame(() => {
      const node = domNode(ref);
      if (!node || node.contains(document.activeElement)) return;
      (focusables(node)[0] ?? node).focus({ preventScroll: true });
    });
    const onKey = (e: KeyboardEvent) => {
      if (openTraps[openTraps.length - 1] !== me) return;
      const node = domNode(ref) ?? root;
      if (!node) return;
      if (e.key === 'Escape' && escape.current) {
        e.preventDefault();
        e.stopPropagation();
        escape.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = focusables(node);
      if (!items.length) {
        e.preventDefault();
        return;
      }
      const first = items[0]!;
      const last = items[items.length - 1]!;
      const current = document.activeElement;
      if (e.shiftKey && (current === first || !node.contains(current))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (current === last || !node.contains(current))) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKey, true);
      openTraps.splice(openTraps.indexOf(me), 1);
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [active, ref]);
}

/** Stops the page behind an overlay from scrolling while it is open. */
export function useScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active || typeof document === 'undefined') return undefined;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
    };
  }, [active]);
}
