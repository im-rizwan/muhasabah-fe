import { Children, type ReactNode } from 'react';

/**
 * True when children hold any bare text ("You have {n} notes" is three
 * children, strings and a number). Such children must go inside a <Text>:
 * a string straight in a <View> throws on native. Nested <Text> and <Strong>
 * still work inside that <Text>; only element-only children go in a <View>.
 */
export function hasTextChildren(children: ReactNode): boolean {
  return Children.toArray(children).some((c) => typeof c === 'string' || typeof c === 'number');
}

/** False for nothing to render: undefined, null, booleans and empty strings. */
export function hasChildren(children: ReactNode): boolean {
  return Children.toArray(children).some((c) => c !== '');
}
