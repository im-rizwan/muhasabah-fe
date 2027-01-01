import type React from 'react';

/** The web's ARIA (see aria.ts). */
export function ariaChecked(on: boolean): object {
  return { 'aria-checked': on };
}

export function ariaToggle(on: boolean): object {
  return { role: 'button', 'aria-pressed': on };
}

export function ariaSelected(on: boolean): object {
  return { 'aria-selected': on };
}

export function ariaExpanded(on: boolean): object {
  return { 'aria-expanded': on };
}

export const LIST_ITEM: object = { role: 'listitem' };

// HTML's token for a city; React Native's types only list the phones' names
export const CITY_AUTOCOMPLETE = 'address-level2' as unknown as 'postal-address-locality';

const NEXT = new Set(['ArrowRight', 'ArrowDown']);
const BACK = new Set(['ArrowLeft', 'ArrowUp']);

/**
 * The ARIA radio group and tab list keys: the arrows move to the next or
 * previous choice (wrapping round) and choose it, Home and End go to the first
 * and last. Spread on the group; it finds the choices by their role and
 * presses them as a click would, so the group's own onChange runs.
 */
export function arrowKeys(role: 'radio' | 'tab'): object {
  return {
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
      // Alt+Left is the browser's Back, and a field inside the group keeps its own arrows
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const target = e.target as HTMLElement;
      if (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      const first = e.key === 'Home';
      const last = e.key === 'End';
      if (!NEXT.has(e.key) && !BACK.has(e.key) && !first && !last) return;
      const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(`[role="${role}"]`)).filter((el) => el.getAttribute('aria-disabled') !== 'true');
      if (!items.length) return;
      const at = items.findIndex((el) => el === document.activeElement || el.contains(document.activeElement));
      const from = at === -1 ? 0 : at;
      const to = first ? 0 : last ? items.length - 1 : (from + (NEXT.has(e.key) ? 1 : -1) + items.length) % items.length;
      e.preventDefault();
      items[to]!.focus();
      items[to]!.click();
    },
  };
}

/**
 * Space ticks a checkbox and flips a switch in every browser, but
 * react-native-web presses only buttons with it, and lets the page scroll.
 */
export function spacePresses(disabled: boolean): object {
  return {
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
      if (e.key !== ' ' || e.target !== e.currentTarget) return;
      e.preventDefault();
      if (!disabled && !e.repeat) e.currentTarget.click();
    },
  };
}

const SLIDES: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, Home: 0, End: 0 };

/** The ARIA slider: the arrows move one, Home and End go to the ends, and Enter or Space presses what it is on. */
export function ariaSlider({ at, of, text, onMove, onPress }: { at: number; of: number; text: string; onMove: (to: number) => void; onPress: () => void }): object {
  return {
    tabIndex: 0,
    'aria-valuemin': 1,
    'aria-valuemax': of,
    'aria-valuenow': at,
    'aria-valuetext': text,
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.target !== e.currentTarget) return;
      const to = e.key === 'Home' ? 1 : e.key === 'End' ? of : at + (SLIDES[e.key] ?? 0);
      if (e.key in SLIDES) {
        e.preventDefault();
        onMove(Math.max(1, Math.min(of, to)));
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (!e.repeat) onPress();
      }
    },
  };
}

/** The grip of a row: the up and down arrows move the row, one place at a time. */
export function gripKeys({ label, onMove }: { label: string; onMove: (way: -1 | 1) => void }): object {
  return {
    role: 'button',
    tabIndex: 0,
    'aria-label': label,
    'aria-description': 'Use the up and down arrow keys',
    'aria-keyshortcuts': 'ArrowUp ArrowDown',
    dataSet: { grip: '' },
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      e.preventDefault();
      onMove(e.key === 'ArrowUp' ? -1 : 1);
    },
  };
}
