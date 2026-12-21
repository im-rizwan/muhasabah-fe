import { useEffect, useRef } from 'react';

/**
 * Calls `onKey` when `key` is pressed on its own (no Ctrl, Cmd or Alt), unless
 * the person is typing in a field or a dialog is open, so a letter typed into
 * a note or pressed behind a dialog never acts on the page.
 */
export function useShortcut(key: string, onKey: () => void, enabled = true): void {
  const handler = useRef(onKey);
  handler.current = onKey;
  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return undefined;
    const listen = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.toLowerCase() !== key.toLowerCase()) return;
      if (isTyping(e.target) || dialogOpen()) return;
      e.preventDefault();
      handler.current();
    };
    document.addEventListener('keydown', listen);
    return () => document.removeEventListener('keydown', listen);
  }, [key, enabled]);
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

function dialogOpen(): boolean {
  return document.querySelector('[aria-modal="true"]') !== null;
}
