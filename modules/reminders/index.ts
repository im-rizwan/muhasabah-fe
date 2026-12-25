import { requireOptionalNativeModule } from 'expo';
import type { EventSubscription } from 'expo-modules-core';

/** What the phone's own part answers about itself. */
export interface RemindersStatus {
  /** The person lets the app show notifications (Android 13 and later, and iPhone, ask them). */
  allowed: boolean;
  /** iPhone: whether they have been asked at all; it can be asked for only once. */
  asked?: boolean;
  /** Android: kinds of reminder switched off in the phone's settings. */
  blockedChannels?: string[];
  /** Of the last ten, how many came half an hour late or more: the phone is holding them back. */
  late: number;
  /** Android: a reminder may come at its very minute; without it, a resting phone may hold one for up to an hour. */
  onTheMinute?: boolean;
  /** When the next one is set for ("2026-12-22T16:27"), if any. */
  next: string | null;
}

export interface RemindersNative {
  /** iPhone only: an answer was just given, and is on disk. */
  addListener(event: 'onAnswer', listener: () => void): EventSubscription;
  /** The coming weeks (NativePlan in src/features/reminders/plan.ts, as JSON), and all that is already done. */
  setPlan(plan: string, settled: string[]): Promise<void>;
  /** The person opened the app: the full number of reminders comes again. */
  engaged(): Promise<void>;
  /** Answers given on reminders that the app hasn't acknowledged, oldest first (JSON). */
  takeTaps(): Promise<string>;
  /** These are safely in the app's own queue. */
  ackTaps(ids: string[]): Promise<void>;
  /** Forgets everything and takes every reminder away. */
  clear(): Promise<void>;
  status(): Promise<RemindersStatus>;
  openNotificationSettings(): Promise<void>;
  /** Android only. */
  openBatterySettings?(): Promise<void>;
  /** Android only: where the person lets reminders come to the minute. */
  openAlarmSettings?(): Promise<void>;
  /** iPhone only: the system's own question. */
  requestPermission?(): Promise<boolean>;
  /** iPhone only: the app is done sending after an answer, so the phone may put it to sleep. */
  finished?(): void;
}

/** Null on the web, in Expo Go and in tests. */
export const native = requireOptionalNativeModule<RemindersNative>('MuhasabahReminders');
