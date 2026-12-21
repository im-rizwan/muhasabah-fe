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
      if (!matches(e, key)) return;
      if (isTyping(e.target) || dialogOpen()) return;
      e.preventDefault();
      handler.current();
    };
    document.addEventListener('keydown', listen);
    return () => document.removeEventListener('keydown', listen);
  }, [key, enabled]);
}

// Shift + / on an Arabic keyboard gives the Arabic question mark
const ALSO: Record<string, string> = { '?': '\u061F' };

/**
 * The key itself, or, for a letter on a non-Latin keyboard (Arabic, Urdu), the
 * same physical key: L there types م, so its code (KeyL) is matched instead.
 */
function matches(e: KeyboardEvent, key: string): boolean {
  const typed = e.key?.toLowerCase();
  if (!typed) return false; // autofill sends keydowns with no key
  if (typed === key.toLowerCase() || typed === ALSO[key]) return true;
  return /^[a-z]$/i.test(key) && !/^[a-z]$/.test(typed) && e.code === `Key${key.toUpperCase()}`;
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

function dialogOpen(): boolean {
  return document.querySelector('[aria-modal="true"]') !== null;
}
