import { requireNativeView, requireOptionalNativeModule, type NativeModule } from 'expo';
import type { ComponentType } from 'react';
import type { ViewProps } from 'react-native';

/** One thing they chose in Apple's list: an app, a whole group of apps, or a website. */
export interface Chosen {
  kind: 'app' | 'group' | 'site';
  /** The name that Apple sealed. It says to nobody which app it is, us included. */
  id: string;
}

/** What the iPhone's own part answers about itself. */
export interface AppleStatus {
  /** They allowed Muhasabah to use Screen Time. */
  allowed: boolean;
  chosen: Chosen[];
  /** Day → how often they left an app for now (JSON). */
  turnedBack: string;
  prayed: string[];
}

/** What came of Apple's question. `managed`: someone else looks after this iPhone; `passcode`: it has none, and Apple needs one. */
export type Asked = 'yes' | 'no' | 'passcode' | 'network' | 'managed' | 'failed';

/** With Apple's Screen Time. */
export interface PauseApple {
  /** ApplePlan in src/features/pause/iphone.ts, as JSON. */
  setPlan(plan: string): Promise<void>;
  clear(): Promise<void>;
  status(): Promise<AppleStatus>;
  /** Apple's own question. */
  ask(): Promise<Asked>;
  /** Apple's own list to choose from. Null when they left it; `tooMany`: more than Apple takes, so nothing was changed. */
  choose(title: string): Promise<{ tooMany: boolean; chosen: Chosen[] } | null>;
  /** Whether Apple's page before an app opened Muhasabah, to change a limit. Said until `wanted` is asked. */
  opened(): Promise<boolean>;
  /** The app whose limit that was. Said once. */
  wanted(): Promise<string | null>;
}

export interface ShortcutStatus {
  /** iOS has run our action before: an automation is set up. Which, and for how many apps, it doesn't say. */
  ran: boolean;
  turnedBack: string;
  prayed: string[];
}

/** Through an automation in Shortcuts: only for those who made one with 1.2 to 1.4. */
export interface PauseShortcut {
  /** ShortcutPlan in src/features/pause/shortcut.ts, as JSON. */
  setShortcut(plan: string): Promise<void>;
  clear(): Promise<void>;
  shortcutStatus(): Promise<ShortcutStatus>;
  /** Shows the question as it will look, at a prayer's time or not. Nothing is opened or counted. */
  preview(app: string, atPrayer: boolean): Promise<void>;
  /** The app runs, but nobody has come to it: nothing may be sent (src/api/quiet.ts). */
  isQuiet(): boolean;
}

declare class PauseModule extends NativeModule<{ onSeen: () => void }> {
  /** Built with Apple's Screen Time (plugins/with-pause-iphone.js). */
  readonly screenTime: boolean;
  /** This iPhone can run our action: iOS 26 or later. */
  readonly shortcut: boolean;
}

const NAME = 'MuhasabahPauseApple';
const here = requireOptionalNativeModule<PauseModule & PauseApple & PauseShortcut>(NAME);

/** Only in a build that Apple gave "Family Controls". Null everywhere else. */
export const apple: PauseApple | null = here?.screenTime ? here : null;
/** On every iPhone that could have an automation, also beside Apple's way: it stays in Shortcuts until they delete it. */
export const shortcut = here?.shortcut ? here : null;

/** How long the iPhone was used, drawn by Apple's part. `day`: 0 is today, 1 yesterday; -1 the usual day of the last seven. */
export const PhoneUseReport: ComponentType<ViewProps & { day: number }> | null = apple ? requireNativeView(NAME, 'PhoneUseReport') : null;

const Label: ComponentType<ViewProps & { item: string }> | null = apple ? requireNativeView(NAME, 'ChosenLabel') : null;
/** The name and the picture of something they chose, drawn by Apple. */
export const ChosenLabel: ComponentType<ViewProps & { chosen: Chosen }> | null = Label && (({ chosen, ...props }) => <Label {...props} item={`${chosen.kind} ${chosen.id}`} />);
