import { planFrom, type NativePlan, type PrayerKnown } from './plan';
import type { PauseSettings } from './settings';
import { PAUSE, SHORTCUT } from './words';

/**
 * The older way on an iPhone, from 1.2 to 1.4: the person made an automation in
 * Apple's Shortcuts app, "when Instagram is opened", with our action in it. Nobody
 * is led there any more, but whoever made one keeps it until they choose their
 * apps in Apple's list: from then on it asks nothing, or two pages would come.
 */
export interface ShortcutPlan extends Pick<NativePlan, 'on' | 'wait' | 'again' | 'prayers' | 'cards' | 'colors'> {
  words: Omit<typeof PAUSE, 'today' | 'minutes' | 'hours' | 'onlyHours' | 'limit'> & typeof SHORTCUT;
}

/** Turned on without any app that we know of: only an automation can be meant. */
export const goesOn = ({ on, apps }: Pick<PauseSettings, 'on' | 'apps'>): boolean => on && Object.keys(apps).length === 0;

export function shortcutPlanFrom(settings: PauseSettings, known?: PrayerKnown | null): ShortcutPlan {
  const { wait, again, prayers, cards, colors } = planFrom(settings, known);
  const { today: _t, minutes: _m, hours: _h, onlyHours: _o, limit: _l, ...words } = PAUSE;
  return { on: goesOn(settings), wait, again, prayers, cards, colors, words: { ...words, ...SHORTCUT } };
}
