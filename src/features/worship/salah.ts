import type { OtherPrayerLog, OtherPrayerType } from '@/api/worship';
import type { IconName } from '@/components/ui/Icon';

/**
 * Worship › Salah's own part: the other prayers (05-other-prayers). The five
 * daily prayers are Today's SalahDay, with its statuses, labels and logging.
 */

// ── Other prayers ─────────────────────────────────────────────────────────────

/** Night prayers take the moon, the rest the arch (OP-Log). */
export function otherPrayerIcon(name: string | undefined): IconName {
  return name && /witr|tahajjud|qiyam|tarawih/i.test(name) ? 'moon' : 'salah';
}

/** "3 rakahs", "1 rakah", or nothing when none were counted. */
export function rakahsText(rakahs: number | null | undefined): string | undefined {
  if (!rakahs) return undefined;
  return `${rakahs} ${rakahs === 1 ? 'rakah' : 'rakahs'}`;
}

/** "Witr logged, 3 rakahs" (OP-Logged), or "Istikhara logged" without a count. */
export function otherPrayerToast(name: string, rakahs: number | null | undefined): string {
  const r = rakahsText(rakahs);
  return r ? `${name} logged, ${r}` : `${name} logged`;
}

/** The types a picker shows: archived ones only when this log already uses one. */
export function pickerTypes<T extends { id: string; archivedAt?: string | null }>(types: T[] | undefined, current?: T): T[] {
  const visible = (types ?? []).filter((t) => !t.archivedAt);
  if (current && !visible.some((t) => t.id === current.id)) visible.push(current);
  return visible;
}

/** "Sunnah, Witr, Duha, Tahajjud, or any prayer you add yourself." from the built-ins. */
export function otherPrayersFooter(types: OtherPrayerType[] | undefined): string {
  const names = (types ?? [])
    .filter((t) => t.isDefault && !t.archivedAt)
    .slice(0, 4)
    .map((t) => t.name);
  return names.length ? `${names.join(', ')}, or any prayer you add yourself.` : 'Any prayer you add yourself.';
}

/** Oldest first, so a new log lands just above "Log another prayer" (the API sends newest first). */
export function inLoggedOrder(logs: OtherPrayerLog[]): OtherPrayerLog[] {
  return [...logs].reverse();
}
