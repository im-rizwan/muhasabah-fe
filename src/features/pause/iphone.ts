import { limitsOf } from './limits';
import { cardsFor, planFrom, type Known, type NativePlan } from './plan';
import type { PauseSettings } from './settings';
import { APPLE } from './words';

/**
 * The pause on an iPhone. Apple puts a page of its own before the apps, with
 * our words and colours and two buttons. It can't count seconds, breathe or
 * count a dhikr; "Open" asks for a second press instead. Which apps were chosen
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
  season: { from: string; until: string } | null;
  hours: NativePlan['hours'];
  prayers: NativePlan['prayers'];
  cards: { title: string; body: string }[];
  words: typeof APPLE;
  colors: NativePlan['colors'];
}

/** The choices of how long an app stays open. */
export const OPEN_FOR = [5, 15, 30] as const;

function cards(settings: PauseSettings): ApplePlan['cards'] {
  return cardsFor(settings).map((card) => {
    if (card.kind === 'dhikr') return { title: card.arabic, body: `${card.title}, ${card.times === 1 ? 'once' : `${card.times} times`}. ${card.invite}` };
    if (card.kind === 'verse') return { title: card.body, body: card.source };
    return { title: card.body, body: '' };
  });
}

export function applePlanFrom(settings: PauseSettings, known?: Known): ApplePlan {
  const { on, hours, season, prayers, colors } = planFrom(settings, known);
  const first = settings.openFor;
  return {
    on,
    twice: settings.wait > 0,
    limit: limitsOf(settings, null)[CHOSEN] ?? 0,
    openFor: [first, ...OPEN_FOR.filter((n) => n !== first)],
    season: season && { from: season.from, until: season.until },
    hours,
    prayers,
    cards: cards(settings),
    words: APPLE,
    colors,
  };
}
