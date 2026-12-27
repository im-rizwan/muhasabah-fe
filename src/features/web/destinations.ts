import type { Href } from 'expo-router';
import type { IconName } from '@/components/ui/Icon';
import { SETTINGS_HREF } from '@/features/navigation';

/**
 * Where the web app's navigation goes: the phone's four tabs in its order, with
 * Growth among them, since a side menu has the room (on a phone it opens from
 * Quick), then Find and Settings (SideNav README: "the
 * same destinations as the TabBar, plus Family and Settings"; Family isn't
 * built, so it is left out rather than shown dead).
 */
export interface Destination {
  id: 'today' | 'plan' | 'worship' | 'growth' | 'rhythm' | 'find' | 'settings';
  label: string;
  icon: IconName;
  href: Href;
  /** Path prefixes that belong to this destination (its nested and focused screens). */
  owns: readonly string[];
}

export const MAIN_DESTINATIONS: readonly Destination[] = [
  { id: 'today', label: 'Today', icon: 'today', href: '/today', owns: ['/today'] },
  { id: 'plan', label: 'Plan', icon: 'tasks', href: '/plan', owns: ['/plan'] },
  { id: 'worship', label: 'Worship', icon: 'salah', href: '/worship', owns: ['/worship', '/quran', '/qibla'] },
  { id: 'growth', label: 'Growth', icon: 'intention', href: '/growth', owns: ['/growth'] },
  { id: 'rhythm', label: 'Rhythm', icon: 'rhythm', href: '/rhythm', owns: ['/rhythm'] },
];

/** Everything by name: what Quick is on the phone. */
export const FIND_DESTINATION: Destination = { id: 'find', label: 'Find', icon: 'search', href: '/find', owns: ['/find'] };

export const SETTINGS_DESTINATION: Destination = {
  id: 'settings',
  label: 'Settings',
  icon: 'settings',
  href: SETTINGS_HREF,
  owns: ['/settings', '/account', '/prayer-times'],
};

export const ALL_DESTINATIONS: readonly Destination[] = [...MAIN_DESTINATIONS, FIND_DESTINATION, SETTINGS_DESTINATION];

function owns(prefix: string, pathname: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/**
 * The destination a path belongs to, so the side menu marks it on nested and
 * focused screens too (/settings/lists/foods keeps Settings, /quran/surah
 * keeps Worship). The root and unknown paths mark nothing.
 */
export function destinationFor(pathname: string): Destination['id'] | null {
  const path = pathname.replace(/\/+$/, '') || '/';
  for (const d of ALL_DESTINATIONS) if (d.owns.some((p) => owns(p, path))) return d.id;
  return null;
}

/** The page's name in the top bar on phones and in the document title. */
export function destinationLabel(id: Destination['id'] | null): string {
  return ALL_DESTINATIONS.find((d) => d.id === id)?.label ?? 'Muhasabah';
}
