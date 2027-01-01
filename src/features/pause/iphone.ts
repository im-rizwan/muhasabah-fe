import type { Chosen } from '../../../modules/pause/iphone';
import { cardsFor, limitsOf, planFrom, type NativePlan, type PrayerKnown } from './plan';
import { withRule, type Rule } from './rules';
import type { PauseSettings } from './settings';
import { APPLE } from './words';

/**
 * The iPhone, with Apple's Screen Time. Apple puts a page of its own before the apps, with our words
 * and colours and two buttons. It can't count seconds or breathe; "Open" asks for a second press
 * instead. Which apps were chosen is Apple's secret, from us too: we hold a sealed name for each, and
 * the rules go by that.
 */

/** What modules/pause/ios reads (PausePlan in Shared/PauseRules.swift). */
export interface ApplePlan {
  on: boolean;
  /** Sealed names. */
  apps: string[];
  limits: Record<string, { minutes: number; title: string }>;
  /** Minutes an app stays open where there is no menu, what the menu of newer iPhones offers, and what "10 more minutes" gives. */
  openFor: number;
  choices: number[];
  more: number;
  prayers: NativePlan['prayers'];
  /** One of them each time, under the question. */
  cards: string[];
  words: typeof APPLE;
  colors: NativePlan['colors'];
}

/** Apple doesn't tell when someone leaves an app, so it stays open for a time. The app's page names it, too. */
export const OPEN_MINUTES = 15;
const CHOICES = [5, 15, 30];
const MORE_MINUTES = 10;

/** What stands under the question. The breathing circle can't: Apple's page doesn't move. */
export function lines(settings: Pick<PauseSettings, 'offer' | 'dhikr' | 'words'>): string[] {
  return cardsFor(settings).flatMap((card) => {
    if (card.kind === 'dhikr') return [`${card.arabic}\n${card.title}. ${card.line}`];
    if (card.kind === 'verse') return [`${card.body}\n\n${card.source}`];
    return card.kind === 'words' ? [card.body] : [];
  });
}

export function applePlanFrom(settings: PauseSettings, known?: PrayerKnown | null): ApplePlan {
  const { on, prayers, colors } = planFrom(settings, known);
  return { on, apps: Object.keys(settings.apps), limits: limitsOf(settings), openFor: OPEN_MINUTES, choices: CHOICES, more: MORE_MINUTES, prayers, cards: lines(settings), words: APPLE, colors };
}

type Ruled = Pick<PauseSettings, 'on' | 'apps' | 'limits'>;

/** After Apple's list: what is new in it asks first, what they took out has no rule any more. Null when nothing changed. */
export function withChosen(ruled: Ruled, before: readonly Chosen[], after: readonly Chosen[]): Ruled | null {
  const had = new Set(before.map((c) => c.id));
  const has = new Set(after.map((c) => c.id));
  const change = (to: Ruled, id: string, rule: Rule | null) => withRule(to, id, '', rule);
  const gone = Object.keys(ruled.apps).filter((id) => !has.has(id));
  const added = after.filter((c) => !had.has(c.id));
  if (!gone.length && !added.length) return null;
  // With all of it turned off and nothing new, it stays off
  const left = ruled.on ? gone.reduce((to, id) => change(to, id, null), ruled) : ruled;
  return added.reduce((to, c) => change(to, c.id, 'ask'), left);
}
