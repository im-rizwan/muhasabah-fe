import { planFrom, type Card, type Known, type NativePlan } from './plan';
import type { PauseSettings } from './settings';
import { PAUSE, SHORTCUT } from './words';

/**
 * The pause on an iPhone without Apple's Screen Time: the person makes an
 * automation in Apple's Shortcuts app, "when Instagram is opened", with our
 * action in it. The page is ours, so it can breathe, count seconds and a dhikr.
 * It can't know how long an app was open, so there is no limit and no figure.
 */
export interface ShortcutPlan extends Pick<NativePlan, 'on' | 'wait' | 'again' | 'hours' | 'prayers' | 'colors'> {
  season: { from: string; until: string } | null;
  cards: Card[];
  words: Pick<typeof PAUSE, 'before' | 'leave' | 'open' | 'openIn' | 'rest' | 'prayer'> & typeof SHORTCUT;
}

export function shortcutPlanFrom(settings: PauseSettings, known?: Known): ShortcutPlan {
  // "Tell me after" needs what only Android has, so the question alone is left out
  const { on, wait, again, hours, prayers, season, cards, colors } = planFrom(settings.offer === 'ask' ? { ...settings, offer: 'breath' } : settings, known);
  const { before, leave, open, openIn, rest, prayer } = PAUSE;
  return { on, wait, again, hours, prayers, season: season && { from: season.from, until: season.until }, cards, colors, words: { before, leave, open, openIn, rest, prayer, ...SHORTCUT } };
}
