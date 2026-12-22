/**
 * On the web the word follows the pointer: Tap where fingers are the main one
 * (a phone's or tablet's browser), Click with a mouse or trackpad (see
 * pointer.ts). Read once, as the page opens.
 */
const touch = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;

export const TAP = touch ? 'Tap' : 'Click';
