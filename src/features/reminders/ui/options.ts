import type { RadioOption } from '@/components/ui/RadioGroup';
import type { LevelId } from '../levels';
import type { ReminderSettings } from '../settings';

/** What a reminder gives away to someone who glances at the phone. */
export const LOCK_SCREEN_OPTIONS: RadioOption<'full' | 'discreet'>[] = [
  { value: 'full', label: 'Name the prayer or habit', description: '“Have you prayed Asr?”' },
  { value: 'discreet', label: 'Keep it private', description: 'Only “A moment for you”' },
];

/** With a routine of three things; more in it brings a few more. */
export const LEVEL_OPTIONS: RadioOption<LevelId>[] = [
  { value: 'one', label: 'One or two', description: 'Good morning, and one moment in the evening to log the day' },
  { value: 'few', label: 'A few', description: 'About 6 a day: a question after each prayer, and the evening' },
  { value: 'steady', label: 'Steady', description: 'About 10 a day: also when each prayer begins' },
  { value: 'close', label: 'Close', description: 'About 15 a day: also your routine through the day, and asking once more' },
  { value: 'always', label: 'Always with you', description: '20 to 30 a day: also before each prayer, before its time ends, and what’s next' },
];

export const DETAILS_OPTIONS: RadioOption<ReminderSettings['details']>[] = [
  { value: 'prayed', label: 'Only whether you prayed' },
  { value: 'when', label: 'Also when', description: '“On time” or “Prayed later”, with the same one tap' },
  { value: 'where', label: 'Also where', description: 'Then “Where did you pray?”, which you can leave unanswered' },
];

export const AGAIN_OPTIONS: RadioOption<ReminderSettings['again']>[] = [
  { value: 'off', label: 'Don’t ask again', description: '“Not yet” still brings one reminder' },
  { value: 'once', label: 'Ask once more' },
  { value: 'hour', label: 'Every hour, while there’s time' },
  { value: 'half', label: 'Every 30 minutes, while there’s time' },
  { value: 'quarter', label: 'Every 15 minutes, while there’s time' },
];

export const IN_DAY_OPTIONS: RadioOption<ReminderSettings['inDay']>[] = [
  { value: 'off', label: 'Only in the evening' },
  { value: 'once', label: 'Each at its own moment in the day' },
  { value: 'often', label: 'All through the day', description: 'Also comes back to what’s still open' },
];
