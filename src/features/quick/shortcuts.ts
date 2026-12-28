import type { Href } from 'expo-router';

/**
 * Where a long press on the app's icon leads (plugins/with-shortcuts.js holds
 * the same four; a test compares them). Qibla has a page that asks nothing
 * first. The others are the person's own and go through the usual start.
 */
export const SHORTCUTS = {
  reading: '/quran/read',
  dhikr: '/worship?section=dhikr',
  prayer: '/today',
} as const satisfies Record<string, Href>;

export type Shortcut = keyof typeof SHORTCUTS;
export const isShortcut = (place: unknown): place is Shortcut => typeof place === 'string' && place in SHORTCUTS;
