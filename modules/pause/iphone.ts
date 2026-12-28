import { requireNativeView, requireOptionalNativeModule } from 'expo';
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

/** Only on an iPhone, in a build that Apple gave "Family Controls". Null everywhere else. */
export const apple = requireOptionalNativeModule<PauseApple>('MuhasabahPauseApple');

/** The phone's use on a usual day, drawn by Apple's part. */
export const UsualDay: ComponentType<ViewProps> | null = apple ? requireNativeView<ViewProps>('MuhasabahPauseApple') : null;
