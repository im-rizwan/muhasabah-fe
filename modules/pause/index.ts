import { requireOptionalNativeModule } from 'expo';

/** What the phone's own part answers about itself. */
export interface PauseStatus {
  /** "Usage access" is on in the phone's settings: Android says which app was open, and for how long. */
  use: boolean;
  /** "Display over other apps" is on: the pause can open in front. */
  over: boolean;
  /** It is noticing openings right now. */
  running: boolean;
  /** No pauses until then (milliseconds), or 0. */
  restUntil: number;
  /** Day → how often they left an app for now (JSON). How often they went on isn't kept. */
  turnedBack: string;
  /** Prayers they said on the pause they have prayed ("2026-12-27/ASR"). Nothing was logged by it. */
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
  rest(until: number): Promise<void>;
  /** The last days, the oldest first (UseDay[], as JSON); "[]" until it is switched on. */
  use(days: number): Promise<string>;
  /** PhoneApp[], as JSON. */
  apps(): Promise<string>;
  icons(ids: string[]): Promise<Record<string, string>>;
  /** Shows the pause as it will look. Nothing is opened or counted. */
  preview(app: string): Promise<void>;
  openUseSettings(): Promise<void>;
  openOverSettings(): Promise<void>;
  openAppPage(): Promise<void>;
}

/** Only on Android. Null on an iPhone, on the web, in Expo Go and in tests. */
export const native = requireOptionalNativeModule<PauseNative>('MuhasabahPause');
