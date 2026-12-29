import { planFrom, type NativePlan, type PrayerKnown } from './plan';
import type { PauseSettings } from './settings';
import { PAUSE, SHORTCUT } from './words';

/**
 * The question on an iPhone without Apple's Screen Time: the person makes an
 * automation in Apple's Shortcuts app, "when Instagram is opened", with our
 * action in it. The page is ours, so it can breathe and count seconds. It can't
 * know how long an app was open, so there is no limit and no figure.
 */
export interface ShortcutPlan extends Pick<NativePlan, 'on' | 'wait' | 'again' | 'prayers' | 'cards' | 'colors'> {
  words: Omit<typeof PAUSE, 'today' | 'minutes' | 'hours' | 'onlyHours' | 'limit'> & typeof SHORTCUT;
}

export function shortcutPlanFrom(settings: PauseSettings, known?: PrayerKnown | null): ShortcutPlan {
  const { on, wait, again, prayers, cards, colors } = planFrom(settings, known);
  const { today: _t, minutes: _m, hours: _h, onlyHours: _o, limit: _l, ...words } = PAUSE;
  return { on, wait, again, prayers, cards, colors, words: { ...words, ...SHORTCUT } };
}
