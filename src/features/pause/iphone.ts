import { cardsFor, planFrom, type NativePlan, type PrayerKnown } from './plan';
import type { PauseSettings } from './settings';
import { APPLE } from './words';

/**
 * With Apple's Screen Time, in a build that has it. Apple puts a page of its own before the apps, with
 * our words and colours and two buttons. It can't count seconds or breathe;
 * "Open" asks for a second press instead. Which apps were chosen
 * is Apple's secret, from us too, so all of them share one limit, each for itself.
 */
export const CHOSEN = 'chosen';

/** What modules/pause/ios reads (PausePlan in Shared/PauseRules.swift). */
export interface ApplePlan {
  on: boolean;
  twice: boolean;
  /** Minutes a day of each app; 0 for none. */
  limit: number;
  /** Minutes an app stays open; the first one where there is no menu. */
  openFor: number[];
  prayers: NativePlan['prayers'];
  cards: { title: string; body: string }[];
  words: Omit<typeof APPLE, 'question'>;
  colors: NativePlan['colors'];
}

/** The choices of how long an app stays open. */
export const OPEN_FOR = [5, 15, 30] as const;

function cards(settings: PauseSettings): ApplePlan['cards'] {
  return cardsFor(settings).map((card) => {
    if (card.kind === 'dhikr') return { title: card.arabic, body: `${card.title}. ${card.line}` };
    if (card.kind === 'verse') return { title: card.body, body: card.source };
    if (card.kind === 'words') return { title: card.body, body: '' };
    return { title: APPLE.question, body: '' };
  });
}

export function applePlanFrom(settings: PauseSettings, known?: PrayerKnown | null): ApplePlan {
  const { on, prayers, colors } = planFrom(settings, known);
  const first = settings.openFor;
  const { question: _question, ...words } = APPLE;
  return { on, twice: true, limit: settings.limits[CHOSEN] ?? 0, openFor: [first, ...OPEN_FOR.filter((n) => n !== first)], prayers, cards: cards(settings), words, colors };
}
