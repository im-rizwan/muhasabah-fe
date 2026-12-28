import { requireNativeView, requireOptionalNativeModule, type NativeModule } from 'expo';
import type { ComponentType } from 'react';
import type { ViewProps } from 'react-native';

/** What the iPhone's own part answers about itself. */
export interface AppleStatus {
  /** They allowed Muhasabah to use Screen Time. */
  allowed: boolean;
  /** How many apps, groups of apps and websites are chosen. Which ones, Apple keeps to itself. */
  chosen: number;
  /** Day → how often they left an app for now (JSON). */
  turnedBack: string;
  prayed: string[];
}

/** With Apple's Screen Time. */
export interface PauseApple {
  /** ApplePlan in src/features/pause/iphone.ts, as JSON. */
  setPlan(plan: string): Promise<void>;
  clear(): Promise<void>;
  status(): Promise<AppleStatus>;
  /** Apple's own question. */
  ask(): Promise<boolean>;
  /** Apple's own list to choose from. How many are chosen, or null when they left it. */
  choose(title: string): Promise<number | null>;
}

export interface ShortcutStatus {
  /** iOS has run our action before: an automation is set up. Which, and for how many apps, it doesn't say. */
  ran: boolean;
  turnedBack: string;
  prayed: string[];
  /** No pauses until then (milliseconds), or 0. */
  restUntil: number;
}

/** Through an automation in Shortcuts, which needs no permission. */
export interface PauseShortcut {
  /** ShortcutPlan in src/features/pause/shortcut.ts, as JSON. */
  setShortcut(plan: string): Promise<void>;
  clear(): Promise<void>;
  shortcutStatus(): Promise<ShortcutStatus>;
  rest(until: number): Promise<void>;
  /** Shows the pause as it will look. Nothing is opened or counted. */
  preview(app: string): Promise<void>;
  /** The app runs, but nobody has come to it: nothing may be sent (src/api/quiet.ts). */
  isQuiet(): boolean;
}

declare class PauseModule extends NativeModule<{ onSeen: () => void }> {
  /** Built with Apple's Screen Time (plugins/with-pause-iphone.js). */
  readonly screenTime: boolean;
  /** This iPhone can run our action: iOS 26 or later. */
  readonly shortcut: boolean;
}

const here = requireOptionalNativeModule<PauseModule & PauseApple & PauseShortcut>('MuhasabahPauseApple');

/** Only in a build that Apple gave "Family Controls". Null everywhere else. */
export const apple: PauseApple | null = here?.screenTime ? here : null;
/** Only on an iPhone, where Screen Time isn't in the build. */
export const shortcut = here && !here.screenTime && here.shortcut ? here : null;

/** The phone's use on a usual day, drawn by Apple's part. */
export const UsualDay: ComponentType<ViewProps> | null = apple ? requireNativeView<ViewProps>('MuhasabahPauseApple') : null;
