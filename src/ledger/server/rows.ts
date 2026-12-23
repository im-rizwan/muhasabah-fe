import { BUILT_IN, CHOICES, type ChoiceName, type ListName } from '../catalogue';
import type { OwnItem, SkillRecord, TopicRecord } from '../record';
import { Refusal, wrong } from './answers';
import type { Desk } from './desk';

/** The items an entry names, as the server answers them. */

const iso = (ms: number) => new Date(ms).toISOString();
/** Built-in items have no day of their own; the server's rows have one, so these do. */
const SINCE = '2026-01-01T00:00:00.000Z';
/** One that was deleted here while another device was using it reads as put away. */
const archivedAt = ({ archived, dropped }: { archived?: number; dropped?: number }) => ((archived ?? dropped) === undefined ? null : iso((archived ?? dropped)!));

export const choiceRow = (name: ChoiceName, id: string) => {
  const found = CHOICES[name].find((c) => c.id === id);
  return found ? { ...found, isActive: true, createdAt: SINCE, updatedAt: SINCE } : null;
};

export interface ListRow {
  id: string;
  name: string;
  requiresRakahCount?: boolean;
  [other: string]: unknown;
}
export const ownRow = (desk: Desk, list: ListName, item: OwnItem): ListRow => ({
  id: item.id, userId: desk.userId, name: item.name, isDefault: false, isActive: true, archivedAt: archivedAt(item), createdAt: iso(item.at), updatedAt: iso(item.changed),
  ...(list === 'other-prayer-types' ? { requiresRakahCount: !!item.rakahs } : null),
  ...(list === 'dhikr-types' ? { arabicText: null } : null),
});
export function builtInRows(list: ListName): ListRow[] {
  return BUILT_IN[list].map(({ id, name, retired, arabicText, requiresRakahCount }) => ({
    id, userId: null, name, isDefault: true, isActive: !retired, archivedAt: null, createdAt: SINCE, updatedAt: SINCE,
    ...(list === 'other-prayer-types' ? { requiresRakahCount: !!requiresRakahCount } : null),
    ...(list === 'dhikr-types' ? { arabicText: arabicText ?? null } : null),
  }));
}
export function listRow(desk: Desk, list: ListName, id: string): ListRow | null {
  const own = desk.ledger.item(list, id);
  return own ? ownRow(desk, list, own) : (builtInRows(list).find((i) => i.id === id) ?? null);
}

/** A new entry can't use an item that was put away. One that already names it keeps it, so an edit still saves. */
export const putAway = (field: string, label: string, id: string) => new Refusal(422, `This ${label} is archived; unarchive it to log with it`, 'ITEM_ARCHIVED', { field, id });

export function usable(desk: Desk, list: ListName, id: string, field: string, label: string, refusal: string, kept?: string): void {
  const own = desk.ledger.item(list, id);
  if (own && (own.dropped === undefined || id === kept)) {
    if (own.archived !== undefined && id !== kept) throw putAway(field, label, id);
    return;
  }
  const item = BUILT_IN[list].find((i) => i.id === id);
  if (!item || (item.retired && id !== kept)) throw wrong(refusal);
}

export const skillRowOf = (desk: Desk, s: SkillRecord) => ({ id: s.id, userId: desk.userId, name: s.name, isActive: true, archivedAt: archivedAt(s), createdAt: iso(s.at), updatedAt: iso(s.changed) });
export const topicRowOf = (skillId: string, t: TopicRecord) => ({ id: t.id, skillId, name: t.name, isPending: t.pending, archivedAt: archivedAt(t), createdAt: iso(t.at), updatedAt: iso(t.changed) });
export const intentionRowOf = (desk: Desk, i: { id: string; name: string; at: number; changed: number; archived?: number }) => ({ id: i.id, userId: desk.userId, name: i.name, isActive: true, archivedAt: archivedAt(i), createdAt: iso(i.at), updatedAt: iso(i.changed) });

export const skillRow = (desk: Desk, id: string) => {
  const skill = desk.ledger.skills.any(id);
  return skill ? skillRowOf(desk, skill) : null;
};
export function topicRow(desk: Desk, id: string) {
  for (const skill of desk.ledger.skills.values()) {
    const topic = skill.topics.find((t) => t.id === id);
    if (topic) return topicRowOf(skill.id, topic);
  }
  return null;
}
export const intentionRow = (desk: Desk, id: string) => {
  const intention = desk.ledger.intentions.any(id);
  return intention ? intentionRowOf(desk, intention) : null;
};
export function ownIntention(desk: Desk, id: string, kept?: string): void {
  const intention = id === kept ? desk.ledger.intentions.any(id) : desk.ledger.intentions.get(id);
  if (!intention) throw wrong('Intention not found or not owned by user');
  if (intention.archived !== undefined && id !== kept) throw putAway('intentionId', 'intention', id);
}
