import type { RadioOption } from '@/components/ui/RadioGroup';

/** What a reminder gives away to someone who glances at the phone. */
export const LOCK_SCREEN_OPTIONS: RadioOption<'full' | 'discreet'>[] = [
  { value: 'full', label: 'Name the prayer or habit', description: '“Have you prayed Asr?”' },
  { value: 'discreet', label: 'Keep it private', description: 'Only “A moment for you”' },
];
