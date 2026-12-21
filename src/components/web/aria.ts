/**
 * ARIA the web needs beyond what React Native's accessibility props give it
 * (web-build/PLAN.md, D). On iOS and Android these add nothing: the phones
 * already read accessibilityRole and accessibilityState.
 */

/** A radio's checked state; react-native-web drops a false one from accessibilityState. */
export function ariaChecked(_on: boolean): object {
  return {};
}

/** A toggle (a chip): the web has no "togglebutton" role, so a button that is pressed or not. */
export function ariaToggle(_on: boolean): object {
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
