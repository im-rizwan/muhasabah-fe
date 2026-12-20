import { dayOf, type Skill, type SkillProgressLog, type SkillTopic } from '@/api/growth';
import { dayHeading, type Day } from '@/features/shared/dates';

/**
 * Progress 0 to 100 as five plain words, never as a percentage (flows/09: "That
 * keeps it a self check, not a score"). Descriptions from GR-Skill-log.
 */
export const LEVELS = [
  { progress: 0, value: 'l0', label: 'Just starting', description: 'New to it, or coming back after a long time' },
  { progress: 25, value: 'l25', label: 'Finding my feet', description: 'Know the basics, still slow' },
  { progress: 50, value: 'l50', label: 'Comfortable', description: 'Can use it without much help' },
  { progress: 75, value: 'l75', label: 'Confident', description: 'Can handle the harder parts' },
  { progress: 100, value: 'l100', label: 'Could teach it', description: 'Know it well enough to explain it' },
] as const;

export type LevelValue = (typeof LEVELS)[number]['value'];

/** The level for any 0 to 100 (the API takes any whole number): the nearest word, rounding down between two. */
export function levelOf(progress: number) {
  const p = Math.max(0, Math.min(100, Math.round(progress)));
  return [...LEVELS].reverse().find((l) => p >= l.progress - 12) ?? LEVELS[0];
}

export function levelByValue(value: string) {
  return LEVELS.find((l) => l.value === value) ?? LEVELS[0];
}

/**
 * GR-Skill-detail's line under the title: "You said it’s going comfortably, on
 * Saturday 12 December." Only Comfortable is drawn; the others are PROPOSED in
 * the same voice.
 */
export function saidLine(progress: number, day: Day, now: Date = new Date()): string {
  const when = dayHeading(day, now);
  const on = when === 'Today' ? 'today' : `on ${when}`;
  switch (levelOf(progress).value) {
    case 'l0':
      return `You said you’re just starting, ${on}.`;
    case 'l25':
      return `You said you’re finding your feet, ${on}.`;
    case 'l50':
      return `You said it’s going comfortably, ${on}.`;
    case 'l75':
      return `You said it’s going confidently, ${on}.`;
    default:
      return `You said you could teach it, ${on}.`;
  }
}

/** A skill's entries, newest first (newest day, then as the API ordered them). */
export function entriesOf(logs: SkillProgressLog[] | undefined, skillId: string): SkillProgressLog[] {
  return (logs ?? []).filter((l) => l.skillId === skillId).sort((a, b) => (dayOf(a.date) < dayOf(b.date) ? 1 : dayOf(a.date) > dayOf(b.date) ? -1 : 0));
}

/** "3 of 8 topics covered" (archived topics left out), or nothing without topics. */
export function topicsLine(topics: SkillTopic[] | undefined): string | null {
  const shown = (topics ?? []).filter((t) => !t.archivedAt);
  if (shown.length === 0) return null;
  const covered = shown.filter((t) => !t.isPending).length;
  return `${covered} of ${shown.length} ${shown.length === 1 ? 'topic' : 'topics'} covered`;
}

/** GR-Skills row subtitle: "Comfortable · 3 of 8 topics covered", "Finding my feet", or just the topics. */
export function skillSubtitle(latest: SkillProgressLog | undefined, topics: SkillTopic[] | undefined): string | undefined {
  const parts = [latest ? levelOf(latest.progress).label : null, topicsLine(topics)].filter(Boolean);
  return parts.length ? parts.join(' · ') : undefined;
}

/** GR-Skill-detail entry subtitle: "Saturday 12 December · Nahw (grammar)". */
export function entrySubtitle(log: SkillProgressLog, topics: SkillTopic[] | undefined, now: Date = new Date()): string {
  const topicName = log.skillTopicId ? (topics?.find((t) => t.id === log.skillTopicId)?.name ?? log.skillTopic?.name) : null;
  const day = dayHeading(dayOf(log.date), now);
  return topicName ? `${day} · ${topicName}` : day;
}

/** Topics as GR-Skill-detail lists them: covered first, then to learn, each in the order they were added. */
export function orderTopics(topics: SkillTopic[] | undefined): SkillTopic[] {
  const shown = (topics ?? []).filter((t) => !t.archivedAt);
  return [...shown.filter((t) => !t.isPending), ...shown.filter((t) => t.isPending)];
}

/** Skills on the list: archived ones left out, in the order they were added. */
export function shownSkills(skills: Skill[] | undefined): Skill[] {
  return (skills ?? []).filter((s) => !s.archivedAt);
}

/** "It has 3 entries in How it’s gone." (GR-Skill-cant-remove) */
export function entriesCount(n: number): string {
  return n === 1 ? '1 entry' : `${n} entries`;
}
