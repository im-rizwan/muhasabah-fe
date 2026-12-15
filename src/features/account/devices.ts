import type { Session } from '@/api/types';
import type { IconName } from '@/components/ui/Icon';

/**
 * The icon for a signed-in device (screen 50): the app and phone browsers
 * get a phone, desktop browsers a laptop, anything unrecognised a globe.
 */
export function deviceIcon(session: Pick<Session, 'deviceName' | 'appVersion'>): IconName {
  if (session.appVersion) return 'phone';
  const name = session.deviceName ?? '';
  if (/\b(iOS|Android)\b/.test(name)) return 'phone';
  if (/\b(macOS|Windows|Linux|ChromeOS)\b/.test(name)) return 'laptop';
  return 'globe';
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;

/**
 * "Active now", "Last active yesterday", "Last active 5 days ago",
 * "Last active 3 weeks ago" (screen 50). Time only: never a place.
 */
export function lastActive(iso: string, now = Date.now()): string {
  const then = new Date(iso).getTime();
  const ago = Math.max(0, now - then);
  if (ago < 5 * MINUTE) return 'Active now';
  if (ago < HOUR) return `Last active ${plural(Math.floor(ago / MINUTE), 'minute')} ago`;
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  if (then >= today.getTime()) return `Last active ${plural(Math.floor(ago / HOUR), 'hour')} ago`;
  if (then >= today.getTime() - DAY) return 'Last active yesterday';
  const days = Math.ceil((today.getTime() - then) / DAY);
  if (days < 7) return `Last active ${days} days ago`;
  if (days < 30) return `Last active ${plural(Math.floor(days / 7), 'week')} ago`;
  if (days < 365) return `Last active ${plural(Math.floor(days / 30), 'month')} ago`;
  return `Last active ${plural(Math.floor(days / 365), 'year')} ago`;
}

/** This device first, then most recently active. */
export function sortSessions(sessions: Session[]): Session[] {
  return [...sessions].sort((a, b) => Number(b.current) - Number(a.current) || Date.parse(b.lastUsedAt) - Date.parse(a.lastUsedAt));
}
