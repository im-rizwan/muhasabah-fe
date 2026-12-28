import { useRouter } from 'expo-router';
import { REMINDERS_HREF } from '@/features/navigation';
import type { TodayNote } from '@/features/today/notes';
import { SLOTS } from '@/features/today/prayers';
import { levelOf } from '../levels';
import { canRemind } from '../phone';
import { useReminderSettings, type ReminderSettings } from '../settings';

/** What comes now that didn't when they turned reminders on. */
function added(s: ReminderSettings) {
  return { calls: !s.hadCalls && SLOTS.some(({ slot }) => slot !== 'FAJR' && s.calls[slot]), where: s.details === 'where' && !s.discreet };
}

/** For someone whose reminders were on before there were levels: what changed, once, with the way back. Closing it keeps them like this. */
export function useReminderNews(): TodayNote | null {
  const router = useRouter();
  const { userId, settings, change } = useReminderSettings();
  const { calls, where } = added(settings);
  if (!canRemind || userId === null || !settings.on || settings.told || !(calls || where)) return null;
  const what = [calls ? 'say when a prayer’s time begins' : null, where ? 'ask where you prayed once you say you have' : null].filter(Boolean).join(', and ');
  return {
    id: 'reminders:more',
    icon: 'bell',
    title: 'Your reminders do more now',
    words: `They ${what}.${levelOf(settings) === 'steady' ? ' That’s about ten a day.' : ''}`,
    action: 'Choose how many',
    onAction: () => {
      change({ told: true });
      router.push(REMINDERS_HREF);
    },
    // As it was: whether each prayer was prayed, and the evening. Fajr's own call is one they chose, and so are all of them once they had them
    second: 'Go back to how it was',
    onSecond: () => change({ ...(settings.hadCalls ? null : { calls: { FAJR: settings.calls.FAJR, ZUHR: false, ASR: false, MAGHRIB: false, ISHA: false } }), details: 'prayed' }),
    onClose: () => change({ told: true }),
  };
}
