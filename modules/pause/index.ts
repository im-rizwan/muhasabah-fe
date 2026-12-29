import { requireOptionalNativeModule } from 'expo';

/** What the phone's own part answers about itself. */
export interface PauseStatus {
  /** "Usage access" is on in the phone's settings: Android says which app was open, and for how long. */
  use: boolean;
  /** "Display over other apps" is on: our page can open in front. */
  over: boolean;
  /** It is noticing openings right now. */
  running: boolean;
  /** The person let it work in the background: Android's own battery saving leaves it alone. */
  background: boolean;
  /** They took that away altogether, in the phone's settings. */
  restricted: boolean;
  /** Who made the phone, in small letters: "oneplus". */
  maker: string;
  /** The last opening that nobody answered: { app, at, stopped } as JSON, or null. `stopped`: the phone had ended us; otherwise it had put us to sleep. */
  missed: string | null;
  /** When our page last stood in front of an app (milliseconds), or 0. */
  shown: number;
  /** When it last looked which app is open, or 0. */
  looked: number;
  /** The last app that it saw come to the front, and when. In memory only. */
  saw: string | null;
  sawAt: number;
  /** The last few openings of apps they chose: [{ at, app, did }] as JSON. In memory only, to find out what is wrong. */
  noted: string;
  /** The last thing that went wrong inside, or "". */
  trouble: string;
  /** Day → how often they left an app for now (JSON). How often they went on isn't kept. */
  turnedBack: string;
  /** Prayers they said on that page they have prayed ("2026-12-27/ASR"). Nothing was logged by it. */
  prayed: string[];
}

/** An app of the phone's own menu. */
export interface PhoneApp {
  id: string;
  name: string;
  /** What its maker says it is, or "". */
  kind: 'social' | 'video' | 'game' | 'news' | '';
  /** False for calls, messages, the phone's settings and its home screen. */
  canPause: boolean;
}

export interface UseDay {
  /** "2026-12-25" */
  day: string;
  /** Package → minutes. */
  apps: Record<string, number>;
}

export interface PauseNative {
  /** NativePlan in src/features/pause/plan.ts, as JSON. */
  setPlan(plan: string): Promise<void>;
  /** Forgets everything and stops. */
  clear(): Promise<void>;
  status(): Promise<PauseStatus>;
  /** Whether the notification or a limit's page asked for the page of this in the app. Said until `wanted` is asked. */
  opened(): Promise<boolean>;
  /** The app whose limit they just pressed to change, on the page that closed it. Said once. */
  wanted(): Promise<string | null>;
  /** The last days, the oldest first (UseDay[], as JSON); "[]" until it is switched on. */
  use(days: number): Promise<string>;
  /** PhoneApp[], as JSON. */
  apps(): Promise<string>;
  icons(ids: string[]): Promise<Record<string, string>>;
  /** Shows the question as it will look, at a prayer's time or not. Nothing is opened or counted. */
  preview(app: string, atPrayer: boolean): Promise<void>;
  openUseSettings(): Promise<void>;
  openOverSettings(): Promise<void>;
  /** Android's own question, whether it may always run in the background. */
  openBackgroundSettings(): Promise<void>;
  openAppPage(): Promise<void>;
}

/** Only on Android. Null on an iPhone, on the web, in Expo Go and in tests. */
export const native = requireOptionalNativeModule<PauseNative>('MuhasabahPause');
