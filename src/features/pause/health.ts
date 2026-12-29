import type { PauseStatus } from '../../../modules/pause';
import type { PauseSettings } from './settings';

/** An opening that nobody answered. */
interface Missed {
  app: string;
  at: number;
  /** The phone had ended us; otherwise it had put us to sleep. */
  stopped: boolean;
}

/**
 * What keeps it from working, the first thing that has to be put right; null when nothing does. It goes by what
 * happened on the phone, not by what was switched on: someone who chose an app must never read that it asks when it doesn't.
 *
 * over: "Display over other apps" is off. stopped: our part on the phone isn't running. missed: an app of theirs opened
 * and nobody asked. background: it works, and the phone may still put it to sleep.
 */
export type Trouble = { kind: 'over' | 'stopped' | 'background' } | { kind: 'missed'; app: string; at: number };

/** Older than this, it says nothing about today. */
const RECENT = 3 * 24 * 60 * 60 * 1000;

export function troubleOf(status: PauseStatus, settings: Pick<PauseSettings, 'on' | 'apps'>, now: number): Trouble | null {
  if (!settings.on) return null;
  if (!status.over) return { kind: 'over' };
  const missed = status.missed ? (JSON.parse(status.missed) as Missed) : null;
  // Our page stood in front of an app since: then it works again
  if (missed && missed.app in settings.apps && missed.at > status.shown && now - missed.at < RECENT) return { kind: 'missed', app: settings.apps[missed.app]!, at: missed.at };
  if (!status.running) return { kind: 'stopped' };
  return status.background && !status.restricted ? null : { kind: 'background' };
}

/** What did we do at an opening (PauseService.kt, `note`), in words for the person who looks whether it works. */
const DID: Record<string, string> = {
  pause: 'Asked you',
  limit: 'Closed for today',
  let: 'Opened, as you allowed it',
  late: 'Noticed too late to ask',
  refused: 'Your phone held our page back, so we laid it over the app',
};

export interface Noted {
  at: number;
  name: string;
  did: string;
}

export function notedOf(json: string, apps: Record<string, string>): Noted[] {
  const all = JSON.parse(json) as { at: number; app: string; did: string }[];
  return all.map(({ at, app, did }) => ({ at, name: apps[app] ?? 'An app', did: DID[did] ?? did })).reverse();
}

/**
 * Where each maker keeps its own switches for apps in the background, beside Android's. As their phones name them in
 * late 2026; null for a phone that has only Android's.
 */
export function makerSteps(maker: string): string[] | null {
  if (/oneplus|oppo|realme/.test(maker)) return ['Tap “Battery usage”.', 'Switch on “Allow background activity”. If your phone asks, tap “Allow”.', 'Switch on “Allow auto launch”.'];
  if (/xiaomi|redmi|poco/.test(maker)) return ['Switch on “Autostart”.', 'Tap “Battery saver” and choose “No restrictions”.', 'Tap “Other permissions” and allow “Display pop-up windows while running in the background”.'];
  if (/samsung/.test(maker)) return ['Tap “Battery”.', 'Choose “Unrestricted”.'];
  if (/vivo|iqoo|huawei|honor|tecno|infinix|itel|asus|meizu/.test(maker)) return ['Look for “Battery”, “Autostart” or “Background”.', 'Choose that Muhasabah may always run.'];
  return null;
}
