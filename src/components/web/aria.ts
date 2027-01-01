/**
 * ARIA the web needs beyond what React Native's accessibility props give it
 * (web-build/PLAN.md, D). On iOS and Android these add nothing: the phones
 * already read accessibilityRole and accessibilityState.
 */

/**
 * A radio's or switch's checked state. react-native-web 0.21 doesn't read
 * accessibilityState at all, so the web needs the aria- attribute itself.
 */
export function ariaChecked(_on: boolean): object {
  return {};
}

/** A toggle (a chip): the web has no "togglebutton" role, so a button that is pressed or not. */
export function ariaToggle(_on: boolean): object {
  return {};
}

/** A tab's selected state (see ariaChecked). */
export function ariaSelected(_on: boolean): object {
  return {};
}

/** Whether what a button opens in place is open (see ariaChecked). */
export function ariaExpanded(_on: boolean): object {
  return {};
}

/** An item of an accessibilityRole="list" container. */
export const LIST_ITEM: object = {};

/** A city field's autofill hint: Android's name for it; aria.web.ts gives the browser's. */
export const CITY_AUTOCOMPLETE = 'postal-address-locality' as const;

/** Arrow keys between a group's radios or tabs; on the web only (aria.web.ts). */
export function arrowKeys(_role: 'radio' | 'tab'): object {
  return {};
}

/** The Space key on a checkbox or switch; on the web only (aria.web.ts). */
export function spacePresses(_disabled: boolean): object {
  return {};
}

/**
 * The grip a row is dragged by (DragList). On the web it is a button of its own
 * that takes the arrow keys. On phones a screen reader passes over it: the row
 * itself has the moves among its actions.
 */
export function gripKeys(_: { label: string; onMove: (way: -1 | 1) => void }): object {
  return { accessible: false, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' };
}

export interface SliderAria {
  /** The place it is at, from 1. */
  at: number;
  of: number;
  /** Where it is, in words. */
  text: string;
  onMove: (to: number) => void;
  /** Enter or Space: what a press on it does. */
  onPress: () => void;
}

/** A slider's value and its keys; on the web only (aria.web.ts). */
export function ariaSlider(_: SliderAria): object {
  return {};
}
